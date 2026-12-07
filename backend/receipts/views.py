"""DRF API Views for Smart Expense Classifier."""
import csv
import os
import time
import uuid
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .apps import DEFAULT_BUDGETS
from .models import Budget, Expense
from .serializers import BudgetUpdateSerializer, ConfirmExpenseSerializer, ExpenseSerializer
from .services.classifier import classify_receipt
from .services.ocr import perform_ocr

ALLOWED_IMAGE_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}


def _ensure_default_budgets():
    if Budget.objects.count() == 0:
        for category, limit, threshold in DEFAULT_BUDGETS:
            Budget.objects.get_or_create(
                category=category,
                defaults={'monthly_limit': limit, 'alert_threshold': threshold},
            )


class HealthCheckView(APIView):
    def get(self, request):
        groq_key = getattr(settings, 'GROQ_API_KEY', '')
        gemini_key = getattr(settings, 'GEMINI_API_KEY', '')
        has_groq = bool(groq_key and groq_key.startswith('gsk_'))
        has_gemini = bool(gemini_key and gemini_key != 'YOUR_GEMINI_API_KEY')

        return Response({
            'status': 'ok',
            'service': 'Smart Expense Classifier API',
            'framework': 'Django + DRF',
            'ocrEngine': 'OpenCV + RapidOCR',
            'database': getattr(settings, 'ACTIVE_DATABASE_TYPE', 'sqlite'),
            'hasGroqKey': has_groq,
            'hasGeminiKey': has_gemini,
            'primaryEngine': (
                'Groq LPU (GPT-OSS 120B)' if has_groq
                else 'Gemini Flash' if has_gemini
                else 'Smart Heuristic Engine'
            ),
            'timestamp': datetime.utcnow().isoformat() + 'Z',
        })


class ScanReceiptView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        uploaded_file = request.FILES.get('receipt')
        sample_path_input = request.data.get('sampleReceiptPath')

        if uploaded_file:
            if uploaded_file.size > 15 * 1024 * 1024:
                return Response(
                    {'error': 'Image file exceeds 15MB maximum upload size.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            ext = Path(uploaded_file.name).suffix.lower() or '.jpg'
            if ext not in ALLOWED_IMAGE_EXTS and not (uploaded_file.content_type or '').startswith('image/'):
                return Response(
                    {'error': 'Only image files (JPEG, PNG, WebP) are allowed.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            upload_dir = Path(settings.MEDIA_ROOT)
            upload_dir.mkdir(parents=True, exist_ok=True)
            filename = f'receipt-{int(time.time() * 1000)}-{uuid.uuid4().hex[:8]}{ext}'
            dest_path = upload_dir / filename

            with open(dest_path, 'wb+') as destination:
                for chunk in uploaded_file.chunks():
                    destination.write(chunk)

            file_path = str(dest_path)
            image_url = f'/uploads/{filename}'

        elif sample_path_input:
            clean_name = os.path.basename(str(sample_path_input))
            candidate_paths = [
                Path(settings.SAMPLES_DIR) / clean_name,
                Path(settings.BASE_DIR) / str(sample_path_input),
            ]
            resolved = next((p for p in candidate_paths if p.exists()), candidate_paths[0])
            if not resolved.exists():
                return Response(
                    {'error': f'Sample receipt "{clean_name}" not found.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            file_path = str(resolved)
            image_url = request.data.get('sampleReceiptUrl') or f'/samples/{clean_name}'
        else:
            return Response(
                {'error': 'No receipt image uploaded or selected.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Step 1 & 2: OpenCV Preprocessing + RapidOCR
        ocr_result = perform_ocr(file_path)
        if not ocr_result.get('success') or not ocr_result.get('rawText', '').strip():
            return Response(
                {
                    'error': 'Unable to extract legible text from receipt. Please ensure photo is clear and well-lit.',
                    'details': ocr_result.get('error', ''),
                },
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        # Step 3: Groq/Gemini LLM Classification + Cross-check
        classification = classify_receipt(
            ocr_result['rawText'],
            ocr_result.get('candidateAmounts', []),
        )
        if not classification.get('success'):
            return Response(
                {'error': classification.get('error', 'Classification failed.')},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response({
            'success': True,
            'data': {
                'merchant': classification['merchant'],
                'date': classification['date'],
                'total': classification['total'],
                'tax': classification['tax'],
                'category': classification['category'],
                'notes': classification['notes'],
                'confidenceScore': classification['confidenceScore'],
                'aiModel': classification['aiModel'],
                'crossCheck': classification['crossCheck'],
                'rawOcrText': ocr_result['rawText'],
                'candidateAmounts': ocr_result['candidateAmounts'],
                'imageUrl': image_url,
            },
        })


class ConfirmExpenseView(APIView):
    def post(self, request):
        serializer = ConfirmExpenseSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid expense data.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        expense = Expense.objects.create(
            merchant=data['merchant'],
            expense_date=data.get('date') or datetime.now().strftime('%Y-%m-%d'),
            total=round(data['total'], 2),
            tax=round(data.get('tax', 0.0), 2),
            category=data.get('category') or 'Other',
            raw_ocr_text=data.get('rawOcrText', ''),
            image_url=data.get('imageUrl'),
            confidence_score=round(data.get('confidenceScore', 0.95), 2),
            ocr_crosscheck_status=data.get('ocrCrosscheckStatus', 'matched'),
            notes=data.get('notes', ''),
        )

        return Response(
            {
                'success': True,
                'message': 'Expense saved successfully to database.',
                'expense': ExpenseSerializer(expense).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ExpenseListView(APIView):
    def get(self, request):
        category = request.query_params.get('category')
        search = request.query_params.get('search')
        try:
            limit = min(max(int(request.query_params.get('limit', 100)), 1), 500)
        except ValueError:
            limit = 100

        queryset = Expense.objects.all()
        if category and category != 'All':
            queryset = queryset.filter(category=category)
        if search:
            queryset = queryset.filter(Q(merchant__icontains=search) | Q(notes__icontains=search))

        expenses_qs = list(queryset[:limit])
        expenses_data = ExpenseSerializer(expenses_qs, many=True).data

        # Category breakdown totals for donut chart (across all expenses)
        stats_qs = (
            Expense.objects.values('category')
            .annotate(total_amount=Sum('total'), count=Count('id'))
            .order_by('-total_amount')
        )
        category_stats = [
            {
                'category': row['category'],
                'total_amount': float(row['total_amount'] or 0),
                'count': int(row['count']),
            }
            for row in stats_qs
        ]

        total_spent = sum(float(e['total'] or 0) for e in expenses_data)
        total_tax = sum(float(e['tax'] or 0) for e in expenses_data)

        return Response({
            'success': True,
            'expenses': expenses_data,
            'categoryStats': category_stats,
            'summary': {
                'totalSpent': round(total_spent, 2),
                'totalTax': round(total_tax, 2),
                'count': len(expenses_data),
            },
        })


class ExpenseDetailView(APIView):
    def put(self, request, pk):
        try:
            expense = Expense.objects.get(pk=pk)
        except Expense.DoesNotExist:
            return Response({'error': 'Expense not found.'}, status=status.HTTP_404_NOT_FOUND)

        for field in ('merchant', 'expense_date', 'total', 'tax', 'category', 'notes'):
            if field in request.data:
                setattr(expense, field, request.data[field])
        expense.save()
        return Response({'success': True, 'message': 'Expense updated successfully.'})

    def delete(self, request, pk):
        try:
            expense = Expense.objects.get(pk=pk)
        except Expense.DoesNotExist:
            return Response({'error': 'Expense not found.'}, status=status.HTTP_404_NOT_FOUND)

        expense.delete()
        return Response({'success': True, 'message': 'Expense deleted successfully.'})


class BudgetListView(APIView):
    def get(self, request):
        _ensure_default_budgets()
        budgets = Budget.objects.all()

        spends_qs = Expense.objects.values('category').annotate(current_spend=Sum('total'))
        spend_map = {row['category']: float(row['current_spend'] or 0) for row in spends_qs}

        enriched = []
        for b in budgets:
            spent = spend_map.get(b.category, 0.0)
            limit = float(b.monthly_limit)
            threshold = float(b.alert_threshold or 80.0)
            percentage = round((spent / limit) * 100) if limit > 0 else 0
            enriched.append({
                'id': b.id,
                'category': b.category,
                'monthly_limit': limit,
                'alert_threshold': threshold,
                'current_spend': round(spent, 2),
                'remaining': round(max(0.0, limit - spent), 2),
                'percentage': percentage,
                'isWarning': threshold <= percentage < 100,
                'isExceeded': percentage >= 100,
            })

        return Response({'success': True, 'budgets': enriched})


class BudgetDetailView(APIView):
    def put(self, request, category):
        serializer = BudgetUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid budget payload.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        budget, _ = Budget.objects.update_or_create(
            category=category,
            defaults={
                'monthly_limit': data['monthly_limit'],
                'alert_threshold': data.get('alert_threshold', 80.0),
            },
        )
        return Response({
            'success': True,
            'message': 'Budget updated successfully.',
            'budget': {
                'category': budget.category,
                'monthly_limit': float(budget.monthly_limit),
                'alert_threshold': float(budget.alert_threshold),
            },
        })


class ExportCSVView(APIView):
    def get(self, request):
        response = HttpResponse(content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = 'attachment; filename="smart-expense-report.csv"'

        writer = csv.writer(response)
        writer.writerow([
            'ID',
            'Date',
            'Merchant',
            'Category',
            'Total',
            'Tax',
            'Confidence',
            'OCR Status',
            'Notes',
        ])

        for exp in Expense.objects.all().order_by('-expense_date', '-id'):
            writer.writerow([
                exp.id,
                exp.expense_date,
                exp.merchant,
                exp.category,
                float(exp.total),
                float(exp.tax),
                float(exp.confidence_score),
                exp.ocr_crosscheck_status,
                exp.notes or '',
            ])

        return response
