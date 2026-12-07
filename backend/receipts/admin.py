from django.contrib import admin
from .models import Expense, Budget


@admin.register(Expense)
class ExpenseAdmin(admin.ModelAdmin):
    list_display = ('id', 'merchant', 'category', 'total', 'tax', 'expense_date', 'ocr_crosscheck_status')
    list_filter = ('category', 'ocr_crosscheck_status')
    search_fields = ('merchant', 'notes', 'raw_ocr_text')
    ordering = ('-expense_date', '-id')


@admin.register(Budget)
class BudgetAdmin(admin.ModelAdmin):
    list_display = ('category', 'monthly_limit', 'alert_threshold', 'updated_at')
    search_fields = ('category',)
