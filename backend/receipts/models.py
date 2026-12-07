"""Django ORM models for Expenses, Budgets, User Profiles, and Trip Bill-Splitting Groups."""
from django.db import models


CATEGORY_CHOICES = [
    ('Food', 'Food'),
    ('Travel', 'Travel'),
    ('Utilities', 'Utilities'),
    ('Shopping', 'Shopping'),
    ('Entertainment', 'Entertainment'),
    ('Healthcare', 'Healthcare'),
    ('Groceries', 'Groceries'),
    ('Other', 'Other'),
]


class UserProfile(models.Model):
    full_name = models.CharField(max_length=120)
    email = models.CharField(max_length=200, blank=True, default='')
    payment_handle = models.CharField(max_length=120, blank=True, default='')
    default_currency = models.CharField(max_length=8, default='₹')
    monthly_budget_goal = models.DecimalField(max_digits=12, decimal_places=2, default=25000.00)
    avatar_color = models.CharField(max_length=20, default='#166534')
    bio = models.CharField(max_length=240, blank=True, default='')
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'user_profiles'
        ordering = ['-is_active', '-updated_at', '-id']

    def __str__(self):
        return self.full_name


class Expense(models.Model):
    merchant = models.CharField(max_length=255)
    expense_date = models.CharField(max_length=50)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    category = models.CharField(max_length=100, choices=CATEGORY_CHOICES, default='Other')
    raw_ocr_text = models.TextField(blank=True, default='')
    image_url = models.CharField(max_length=500, blank=True, null=True)
    confidence_score = models.DecimalField(max_digits=5, decimal_places=2, default=0.95)
    ocr_crosscheck_status = models.CharField(max_length=50, default='matched')
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'expenses'
        ordering = ['-expense_date', '-id']

    def __str__(self):
        return f'{self.merchant} ({self.category}) - {self.total}'


class Budget(models.Model):
    category = models.CharField(max_length=100, unique=True)
    monthly_limit = models.DecimalField(max_digits=10, decimal_places=2)
    alert_threshold = models.DecimalField(max_digits=5, decimal_places=2, default=80.00)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'budgets'
        ordering = ['-monthly_limit']

    def __str__(self):
        return f'{self.category}: {self.monthly_limit}'


class TripGroup(models.Model):
    name = models.CharField(max_length=160)
    description = models.CharField(max_length=300, blank=True, default='')
    currency = models.CharField(max_length=8, default='₹')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'trip_groups'
        ordering = ['-created_at', '-id']

    def __str__(self):
        return self.name


class GroupMember(models.Model):
    group = models.ForeignKey(TripGroup, related_name='members', on_delete=models.CASCADE)
    name = models.CharField(max_length=120)
    contact = models.CharField(max_length=150, blank=True, default='')
    is_self = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'group_members'
        ordering = ['id']

    def __str__(self):
        return f'{self.name} ({self.group.name})'


class GroupExpense(models.Model):
    group = models.ForeignKey(TripGroup, related_name='expenses', on_delete=models.CASCADE)
    title = models.CharField(max_length=255)
    expense_date = models.CharField(max_length=50)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    category = models.CharField(max_length=100, default='Travel')
    paid_by = models.ForeignKey(GroupMember, related_name='paid_expenses', on_delete=models.CASCADE)
    split_type = models.CharField(max_length=20, default='equal')
    is_settlement = models.BooleanField(default=False)
    notes = models.TextField(blank=True, default='')
    image_url = models.CharField(max_length=500, blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'group_expenses'
        ordering = ['-expense_date', '-id']

    def __str__(self):
        return f'{self.title} - {self.total} ({self.group.name})'


class ExpenseSplit(models.Model):
    group_expense = models.ForeignKey(GroupExpense, related_name='splits', on_delete=models.CASCADE)
    member = models.ForeignKey(GroupMember, related_name='splits', on_delete=models.CASCADE)
    owed_amount = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        db_table = 'expense_splits'
        ordering = ['id']
