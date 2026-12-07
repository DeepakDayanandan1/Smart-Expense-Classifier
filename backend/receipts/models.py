"""Django ORM models for Expense tracking and Category Budgets."""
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
