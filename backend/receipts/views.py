"""DRF API Views for Receipt Scanning, Expenses, Budgets, User Profiles, and Trip Group Splits."""
import csv
import os
import time
import uuid
from datetime import datetime
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q, Sum
from django.http import HttpResponse
from rest_framework import status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .apps import DEFAULT_BUDGETS
from .models import (
    Budget,
    Expense,
    ExpenseSplit,
    GroupExpense,
    GroupMember,
    TripGroup,
    UserProfile,
)
from .serializers import (
    AddGroupMemberSerializer,
    BudgetUpdateSerializer,
    ConfirmExpenseSerializer,
    CreateGroupExpenseSerializer,
    CreateTripGroupSerializer,
    ExpenseSerializer,
    GroupMemberSerializer,
    SettleGroupBalanceSerializer,
    UserProfileInputSerializer,
    UserProfileSerializer,
)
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


def _compute_group_payload(group: TripGroup):
    """Build complete serialized group detail including per-member balances & minimum transfers."""
    members = list(group.members.all().order_by('id'))
    expenses = list(
        group.expenses.select_related('paid_by')
        .prefetch_related('splits__member')
        .all()
    )

    paid_map = {m.id: 0 for m in members}
    share_map = {m.id: 0 for m in members}
    expense_items = []

    total_trip_spend_cents = 0

    for exp in expenses:
        total_cents = round(float(exp.total) * 100)
        if not exp.is_settlement:
            total_trip_spend_cents += total_cents

        if exp.paid_by_id in paid_map:
            paid_map[exp.paid_by_id] += total_cents

        splits_out = []
        for sp in exp.splits.all():
            owed_cents = round(float(sp.owed_amount) * 100)
            if sp.member_id in share_map:
                share_map[sp.member_id] += owed_cents
            splits_out.append({
                'member_id': sp.member_id,
                'member_name': sp.member.name,
                'owed_amount': round(owed_cents / 100.0, 2),
            })

        expense_items.append({
            'id': exp.id,
            'title': exp.title,
            'expense_date': exp.expense_date,
            'total': round(total_cents / 100.0, 2),
            'category': exp.category,
            'paid_by_id': exp.paid_by_id,
            'paid_by_name': exp.paid_by.name,
            'split_type': exp.split_type,
            'is_settlement': exp.is_settlement,
            'notes': exp.notes,
            'image_url': exp.image_url,
            'splits': splits_out,
            'created_at': exp.created_at,
        })

    # Member balances (in cents for exact arithmetic)
    balances = []
    creditors = []
    debtors = []

    for m in members:
        paid_c = paid_map[m.id]
        share_c = share_map[m.id]
        net_c = paid_c - share_c
        balances.append({
            'member_id': m.id,
            'name': m.name,
            'contact': m.contact,
            'is_self': m.is_self,
            'paid': round(paid_c / 100.0, 2),
            'share': round(share_c / 100.0, 2),
            'net_balance': round(net_c / 100.0, 2),
        })
        if net_c > 0:
            creditors.append([m.id, m.name, net_c])
        elif net_c < 0:
            debtors.append([m.id, m.name, -net_c])

    # Greedy minimum-transfer settlement plan
    creditors.sort(key=lambda x: x[2], reverse=True)
    debtors.sort(key=lambda x: x[2], reverse=True)
    settlements = []
    i = 0
    j = 0
    while i < len(debtors) and j < len(creditors):
        d_id, d_name, d_amt = debtors[i]
        c_id, c_name, c_amt = creditors[j]
        transfer = min(d_amt, c_amt)
        if transfer > 0:
            settlements.append({
                'from_member_id': d_id,
                'from_name': d_name,
                'to_member_id': c_id,
                'to_name': c_name,
                'amount': round(transfer / 100.0, 2),
            })
        debtors[i][2] -= transfer
        creditors[j][2] -= transfer
        if debtors[i][2] == 0:
            i += 1
        if creditors[j][2] == 0:
            j += 1

    return {
        'id': group.id,
        'name': group.name,
        'description': group.description,
        'currency': group.currency,
        'created_at': group.created_at,
        'member_count': len(members),
        'total_spend': round(total_trip_spend_cents / 100.0, 2),
        'members': GroupMemberSerializer(members, many=True).data,
        'expenses': expense_items,
        'balances': balances,
        'settlements': settlements,
    }


class HealthCheckView(APIView):
    def get(self, request):
        groq_key = getattr(settings, 'GROQ_API_KEY', '')
        gemini_key = getattr(settings, 'GEMINI_API_KEY', '')
        has_groq = bool(groq_key and groq_key.startswith('gsk_'))
        has_gemini = bool(gemini_key and gemini_key != 'YOUR_GEMINI_API_KEY')

        return Response({
            'status': 'ok',
            'service': 'Finora API',
            'framework': 'Django + DRF',
            'ocrEngine': 'OpenCV + RapidOCR',
            'database': getattr(settings, 'ACTIVE_DATABASE_TYPE', 'sqlite'),
            'hasGroqKey': has_groq,
            'hasGeminiKey': has_gemini,
            'primaryEngine': (
                'Groq LPU' if has_groq
                else 'Gemini Flash' if has_gemini
                else 'Local Engine'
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

        ocr_result = perform_ocr(file_path)
        if not ocr_result.get('success') or not ocr_result.get('rawText', '').strip():
            return Response(
                {
                    'error': 'Unable to extract legible text from receipt. Please ensure photo is clear and well-lit.',
                    'details': ocr_result.get('error', ''),
                },
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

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
        with transaction.atomic():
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
                notes = data.get('notes', '') or 'Settled in Meridian'
            )

        return Response(
            {
                'success': True,
                'message': 'Expense saved successfully.',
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
        response['Content-Disposition'] = 'attachment; filename="finora-expenses.csv"'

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


# ========================================================
# USER PROFILES API
# ========================================================
class ProfileListView(APIView):
    def get(self, request):
        profiles = UserProfile.objects.all()
        active_profile = profiles.filter(is_active=True).first() or profiles.first()
        return Response({
            'success': True,
            'profiles': UserProfileSerializer(profiles, many=True).data,
            'activeProfile': UserProfileSerializer(active_profile).data if active_profile else None,
        })

    def post(self, request):
        serializer = UserProfileInputSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid profile details.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        with transaction.atomic():
            if data.get('is_active', True):
                UserProfile.objects.update(is_active=False)
            profile = UserProfile.objects.create(**data)

        return Response(
            {
                'success': True,
                'message': 'Profile created successfully.',
                'profile': UserProfileSerializer(profile).data,
            },
            status=status.HTTP_201_CREATED,
        )


class ProfileDetailView(APIView):
    def put(self, request, pk):
        try:
            profile = UserProfile.objects.get(pk=pk)
        except UserProfile.DoesNotExist:
            return Response({'error': 'Profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = UserProfileInputSerializer(data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid profile details.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        with transaction.atomic():
            if data.get('is_active'):
                UserProfile.objects.exclude(pk=pk).update(is_active=False)
            for key, value in data.items():
                setattr(profile, key, value)
            profile.save()

        return Response({
            'success': True,
            'message': 'Profile updated.',
            'profile': UserProfileSerializer(profile).data,
        })

    def delete(self, request, pk):
        try:
            profile = UserProfile.objects.get(pk=pk)
        except UserProfile.DoesNotExist:
            return Response({'error': 'Profile not found.'}, status=status.HTTP_404_NOT_FOUND)

        was_active = profile.is_active
        profile.delete()
        if was_active:
            next_profile = UserProfile.objects.first()
            if next_profile:
                next_profile.is_active = True
                next_profile.save()

        return Response({'success': True, 'message': 'Profile deleted.'})


# ========================================================
# TRIP GROUPS & BILL SPLITTING API
# ========================================================
class TripGroupListView(APIView):
    def get(self, request):
        groups = TripGroup.objects.prefetch_related('members', 'expenses').all()
        items = []
        for g in groups:
            total_spend = sum(
                float(e.total) for e in g.expenses.all() if not e.is_settlement
            )
            items.append({
                'id': g.id,
                'name': g.name,
                'description': g.description,
                'currency': g.currency,
                'member_count': g.members.count(),
                'expense_count': len([e for e in g.expenses.all() if not e.is_settlement]),
                'total_spend': round(total_spend, 2),
                'members': GroupMemberSerializer(g.members.all(), many=True).data,
                'created_at': g.created_at,
            })
        return Response({'success': True, 'groups': items})

    def post(self, request):
        serializer = CreateTripGroupSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid group payload.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        with transaction.atomic():
            group = TripGroup.objects.create(
                name=data['name'].strip(),
                description=data.get('description', '').strip(),
                currency=data.get('currency', '₹'),
            )
            seen_names = set()
            for raw_member in data.get('members', []):
                m_name = str(raw_member.get('name', '')).strip()
                if not m_name or m_name.lower() in seen_names:
                    continue
                seen_names.add(m_name.lower())
                GroupMember.objects.create(
                    group=group,
                    name=m_name,
                    contact=str(raw_member.get('contact', '')).strip(),
                    is_self=bool(raw_member.get('is_self', False)),
                )

        return Response(
            {
                'success': True,
                'message': 'Trip group created.',
                'group': _compute_group_payload(group),
            },
            status=status.HTTP_201_CREATED,
        )


class TripGroupDetailView(APIView):
    def get(self, request, pk):
        try:
            group = TripGroup.objects.get(pk=pk)
        except TripGroup.DoesNotExist:
            return Response({'error': 'Trip group not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({'success': True, 'group': _compute_group_payload(group)})

    def delete(self, request, pk):
        try:
            group = TripGroup.objects.get(pk=pk)
        except TripGroup.DoesNotExist:
            return Response({'error': 'Trip group not found.'}, status=status.HTTP_404_NOT_FOUND)
        group.delete()
        return Response({'success': True, 'message': 'Trip group deleted.'})


class TripGroupMembersView(APIView):
    def post(self, request, pk):
        try:
            group = TripGroup.objects.get(pk=pk)
        except TripGroup.DoesNotExist:
            return Response({'error': 'Trip group not found.'}, status=status.HTTP_404_NOT_FOUND)

        # Accept either single member or list of members
        raw_list = request.data.get('members') if isinstance(request.data, dict) and 'members' in request.data else [request.data]
        added = []

        with transaction.atomic():
            for entry in raw_list:
                serializer = AddGroupMemberSerializer(data=entry)
                if not serializer.is_valid():
                    return Response(
                        {'error': 'Invalid member data.', 'details': serializer.errors},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                m_data = serializer.validated_data
                clean_name = m_data['name'].strip()
                if group.members.filter(name__iexact=clean_name).exists():
                    continue
                member = GroupMember.objects.create(
                    group=group,
                    name=clean_name,
                    contact=m_data.get('contact', '').strip(),
                    is_self=bool(m_data.get('is_self', False)),
                )
                added.append(member)

        return Response(
            {
                'success': True,
                'message': f'Added {len(added)} member(s) to group.',
                'group': _compute_group_payload(group),
            },
            status=status.HTTP_201_CREATED,
        )


class TripGroupMemberDeleteView(APIView):
    def delete(self, request, pk, member_id):
        try:
            member = GroupMember.objects.get(pk=member_id, group_id=pk)
        except GroupMember.DoesNotExist:
            return Response({'error': 'Member not found in this group.'}, status=status.HTTP_404_NOT_FOUND)

        if member.paid_expenses.exists() or member.splits.exists():
            return Response(
                {'error': 'Cannot remove a member who is already part of recorded group bills.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        group = member.group
        member.delete()
        return Response({'success': True, 'group': _compute_group_payload(group)})


class TripGroupExpensesView(APIView):
    def post(self, request, pk):
        try:
            group = TripGroup.objects.get(pk=pk)
        except TripGroup.DoesNotExist:
            return Response({'error': 'Trip group not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = CreateGroupExpenseSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid group bill data.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        try:
            payer = GroupMember.objects.get(pk=data['paid_by_id'], group=group)
        except GroupMember.DoesNotExist:
            return Response({'error': 'Selected payer is not in this group.'}, status=status.HTTP_400_BAD_REQUEST)

        all_members = list(group.members.all().order_by('id'))
        if not all_members:
            return Response({'error': 'Add at least one member to the group first.'}, status=status.HTTP_400_BAD_REQUEST)

        participant_ids = data.get('participant_ids') or [m.id for m in all_members]
        participants = [m for m in all_members if m.id in participant_ids]
        if not participants:
            return Response({'error': 'Select at least one person to split this bill with.'}, status=status.HTTP_400_BAD_REQUEST)

        total_cents = round(float(data['total']) * 100)
        split_type = data.get('split_type', 'equal')

        split_rows = []
        if split_type == 'equal':
            n = len(participants)
            base = total_cents // n
            remainder = total_cents % n
            for idx, m in enumerate(participants):
                cents = base + (1 if idx < remainder else 0)
                split_rows.append((m, Decimal(cents) / Decimal(100)))
        else:
            custom_map = data.get('custom_splits') or {}
            custom_sum_cents = 0
            for m in participants:
                amt = float(custom_map.get(str(m.id), custom_map.get(m.id, 0)))
                c = round(amt * 100)
                custom_sum_cents += c
                if c > 0:
                    split_rows.append((m, Decimal(c) / Decimal(100)))
            if abs(custom_sum_cents - total_cents) > 2:
                return Response(
                    {'error': f'Custom split amounts ({custom_sum_cents/100:.2f}) must equal total ({total_cents/100:.2f}).'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        with transaction.atomic():
            group_expense = GroupExpense.objects.create(
                group=group,
                title=data['title'].strip(),
                expense_date=data.get('expense_date') or datetime.now().strftime('%Y-%m-%d'),
                total=Decimal(total_cents) / Decimal(100),
                category=data.get('category') or 'Travel',
                paid_by=payer,
                split_type=split_type,
                is_settlement=False,
                notes=data.get('notes', ''),
                image_url=data.get('image_url'),
            )
            ExpenseSplit.objects.bulk_create([
                ExpenseSplit(group_expense=group_expense, member=m, owed_amount=amt)
                for m, amt in split_rows
            ])

        return Response(
            {
                'success': True,
                'message': 'Group bill added and split.',
                'group': _compute_group_payload(group),
            },
            status=status.HTTP_201_CREATED,
        )


class TripGroupExpenseDeleteView(APIView):
    def delete(self, request, pk, exp_id):
        try:
            exp = GroupExpense.objects.get(pk=exp_id, group_id=pk)
        except GroupExpense.DoesNotExist:
            return Response({'error': 'Group expense not found.'}, status=status.HTTP_404_NOT_FOUND)

        group = exp.group
        exp.delete()
        return Response({'success': True, 'group': _compute_group_payload(group)})


class TripGroupSettleView(APIView):
    def post(self, request, pk):
        try:
            group = TripGroup.objects.get(pk=pk)
        except TripGroup.DoesNotExist:
            return Response({'error': 'Trip group not found.'}, status=status.HTTP_404_NOT_FOUND)

        serializer = SettleGroupBalanceSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {'error': 'Invalid settlement payload.', 'details': serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        try:
            from_member = GroupMember.objects.get(pk=data['from_member_id'], group=group)
            to_member = GroupMember.objects.get(pk=data['to_member_id'], group=group)
        except GroupMember.DoesNotExist:
            return Response({'error': 'Both members must belong to this group.'}, status=status.HTTP_400_BAD_REQUEST)

        if from_member.id == to_member.id:
            return Response({'error': 'Cannot settle with the same person.'}, status=status.HTTP_400_BAD_REQUEST)

        amt = Decimal(round(float(data['amount']) * 100)) / Decimal(100)
        with transaction.atomic():
            settlement_exp = GroupExpense.objects.create(
                group=group,
                title=f'Settlement: {from_member.name} → {to_member.name}',
                expense_date=datetime.now().strftime('%Y-%m-%d'),
                total=amt,
                category='Settlement',
                paid_by=from_member,
                split_type='custom',
                is_settlement=True,
                notes=data.get('notes', '') or 'Settled in Finora',
            )
            ExpenseSplit.objects.create(
                group_expense=settlement_exp,
                member=to_member,
                owed_amount=amt,
            )

        return Response(
            {
                'success': True,
                'message': 'Settlement recorded.',
                'group': _compute_group_payload(group),
            },
            status=status.HTTP_201_CREATED,
        )
