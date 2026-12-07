from django.contrib import admin
from .models import Budget, Expense, ExpenseSplit, GroupExpense, GroupMember, TripGroup, UserProfile


@admin.register(UserProfile)
class UserProfileAdmin(admin.ModelAdmin):
    list_display = ('id', 'full_name', 'email', 'payment_handle', 'default_currency', 'is_active')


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


@admin.register(TripGroup)
class TripGroupAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'currency', 'created_at')


@admin.register(GroupMember)
class GroupMemberAdmin(admin.ModelAdmin):
    list_display = ('id', 'name', 'group', 'is_self')


@admin.register(GroupExpense)
class GroupExpenseAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'group', 'total', 'paid_by', 'split_type', 'is_settlement', 'expense_date')


@admin.register(ExpenseSplit)
class ExpenseSplitAdmin(admin.ModelAdmin):
    list_display = ('id', 'group_expense', 'member', 'owed_amount')
