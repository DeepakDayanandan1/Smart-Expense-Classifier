"""DRF Serializers for Expense and Budget payloads."""
from rest_framework import serializers
from .models import Expense, Budget


class ExpenseSerializer(serializers.ModelSerializer):
    total = serializers.FloatField()
    tax = serializers.FloatField()
    confidence_score = serializers.FloatField()

    class Meta:
        model = Expense
        fields = [
            'id',
            'merchant',
            'expense_date',
            'total',
            'tax',
            'category',
            'raw_ocr_text',
            'image_url',
            'confidence_score',
            'ocr_crosscheck_status',
            'notes',
            'created_at',
        ]


class ConfirmExpenseSerializer(serializers.Serializer):
    merchant = serializers.CharField(max_length=255)
    date = serializers.CharField(max_length=50, required=False, allow_blank=True)
    total = serializers.FloatField(min_value=0)
    tax = serializers.FloatField(required=False, default=0.0, min_value=0)
    category = serializers.CharField(max_length=100, required=False, default='Other')
    rawOcrText = serializers.CharField(required=False, allow_blank=True, default='')
    imageUrl = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True, default=None)
    confidenceScore = serializers.FloatField(required=False, default=0.95)
    ocrCrosscheckStatus = serializers.CharField(max_length=50, required=False, default='matched')
    notes = serializers.CharField(required=False, allow_blank=True, default='')


class BudgetUpdateSerializer(serializers.Serializer):
    monthly_limit = serializers.FloatField(min_value=0)
    alert_threshold = serializers.FloatField(required=False, default=80.0, min_value=1, max_value=100)
