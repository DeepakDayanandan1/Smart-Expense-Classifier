"""DRF Serializers for Expenses, Budgets, User Profiles, and Trip Bill-Splitting Groups."""
from rest_framework import serializers
from .models import (
    Budget,
    Expense,
    ExpenseSplit,
    GroupExpense,
    GroupMember,
    TripGroup,
    UserProfile,
)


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


class UserProfileSerializer(serializers.ModelSerializer):
    monthly_budget_goal = serializers.FloatField()

    class Meta:
        model = UserProfile
        fields = [
            'id',
            'full_name',
            'email',
            'payment_handle',
            'default_currency',
            'monthly_budget_goal',
            'avatar_color',
            'bio',
            'is_active',
            'created_at',
            'updated_at',
        ]


class UserProfileInputSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=120)
    email = serializers.CharField(max_length=200, required=False, allow_blank=True, default='')
    payment_handle = serializers.CharField(max_length=120, required=False, allow_blank=True, default='')
    default_currency = serializers.CharField(max_length=8, required=False, default='₹')
    monthly_budget_goal = serializers.FloatField(required=False, default=25000.0, min_value=0)
    avatar_color = serializers.CharField(max_length=20, required=False, default='#166534')
    bio = serializers.CharField(max_length=240, required=False, allow_blank=True, default='')
    is_active = serializers.BooleanField(required=False, default=True)


class GroupMemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = GroupMember
        fields = ['id', 'name', 'contact', 'is_self', 'created_at']


class CreateTripGroupSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=160)
    description = serializers.CharField(max_length=300, required=False, allow_blank=True, default='')
    currency = serializers.CharField(max_length=8, required=False, default='₹')
    members = serializers.ListField(
        child=serializers.DictField(),
        required=False,
        default=list,
    )


class AddGroupMemberSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    contact = serializers.CharField(max_length=150, required=False, allow_blank=True, default='')
    is_self = serializers.BooleanField(required=False, default=False)


class CreateGroupExpenseSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=255)
    total = serializers.FloatField(min_value=0.01)
    expense_date = serializers.CharField(max_length=50, required=False, allow_blank=True)
    category = serializers.CharField(max_length=100, required=False, default='Travel')
    paid_by_id = serializers.IntegerField()
    split_type = serializers.ChoiceField(choices=['equal', 'custom'], default='equal')
    participant_ids = serializers.ListField(
        child=serializers.IntegerField(),
        required=False,
        default=list,
    )
    custom_splits = serializers.DictField(
        child=serializers.FloatField(min_value=0),
        required=False,
        default=dict,
    )
    notes = serializers.CharField(required=False, allow_blank=True, default='')
    image_url = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True, default=None)


class SettleGroupBalanceSerializer(serializers.Serializer):
    from_member_id = serializers.IntegerField()
    to_member_id = serializers.IntegerField()
    amount = serializers.FloatField(min_value=0.01)
    notes = serializers.CharField(required=False, allow_blank=True, default='')
