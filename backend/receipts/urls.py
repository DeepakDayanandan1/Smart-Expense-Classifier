"""URL routes for Expenses, Budgets, Profiles, and Trip Group Splits."""
from django.urls import path
from .views import (
    BudgetDetailView,
    BudgetListView,
    ConfirmExpenseView,
    ExpenseDetailView,
    ExpenseListView,
    ExportCSVView,
    ProfileDetailView,
    ProfileListView,
    ScanReceiptView,
    TripGroupDetailView,
    TripGroupExpenseDeleteView,
    TripGroupExpensesView,
    TripGroupListView,
    TripGroupMemberDeleteView,
    TripGroupMembersView,
    TripGroupSettleView,
)

urlpatterns = [
    # Receipts & Personal Expenses
    path('scan', ScanReceiptView.as_view(), name='receipt-scan'),
    path('scan/', ScanReceiptView.as_view(), name='receipt-scan-slash'),
    path('confirm', ConfirmExpenseView.as_view(), name='receipt-confirm'),
    path('confirm/', ConfirmExpenseView.as_view(), name='receipt-confirm-slash'),
    path('expenses', ExpenseListView.as_view(), name='expense-list'),
    path('expenses/', ExpenseListView.as_view(), name='expense-list-slash'),
    path('expenses/<int:pk>', ExpenseDetailView.as_view(), name='expense-detail'),
    path('expenses/<int:pk>/', ExpenseDetailView.as_view(), name='expense-detail-slash'),
    path('budgets', BudgetListView.as_view(), name='budget-list'),
    path('budgets/', BudgetListView.as_view(), name='budget-list-slash'),
    path('budgets/<str:category>', BudgetDetailView.as_view(), name='budget-detail'),
    path('budgets/<str:category>/', BudgetDetailView.as_view(), name='budget-detail-slash'),
    path('export-csv', ExportCSVView.as_view(), name='export-csv'),
    path('export-csv/', ExportCSVView.as_view(), name='export-csv-slash'),

    # User Profiles
    path('profiles', ProfileListView.as_view(), name='profile-list'),
    path('profiles/', ProfileListView.as_view(), name='profile-list-slash'),
    path('profiles/<int:pk>', ProfileDetailView.as_view(), name='profile-detail'),
    path('profiles/<int:pk>/', ProfileDetailView.as_view(), name='profile-detail-slash'),

    # Trip Groups & Equal / Manual Bill Splits
    path('groups', TripGroupListView.as_view(), name='group-list'),
    path('groups/', TripGroupListView.as_view(), name='group-list-slash'),
    path('groups/<int:pk>', TripGroupDetailView.as_view(), name='group-detail'),
    path('groups/<int:pk>/', TripGroupDetailView.as_view(), name='group-detail-slash'),
    path('groups/<int:pk>/members', TripGroupMembersView.as_view(), name='group-members'),
    path('groups/<int:pk>/members/', TripGroupMembersView.as_view(), name='group-members-slash'),
    path('groups/<int:pk>/members/<int:member_id>', TripGroupMemberDeleteView.as_view(), name='group-member-delete'),
    path('groups/<int:pk>/members/<int:member_id>/', TripGroupMemberDeleteView.as_view(), name='group-member-delete-slash'),
    path('groups/<int:pk>/expenses', TripGroupExpensesView.as_view(), name='group-expenses'),
    path('groups/<int:pk>/expenses/', TripGroupExpensesView.as_view(), name='group-expenses-slash'),
    path('groups/<int:pk>/expenses/<int:exp_id>', TripGroupExpenseDeleteView.as_view(), name='group-expense-delete'),
    path('groups/<int:pk>/expenses/<int:exp_id>/', TripGroupExpenseDeleteView.as_view(), name='group-expense-delete-slash'),
    path('groups/<int:pk>/settle', TripGroupSettleView.as_view(), name='group-settle'),
    path('groups/<int:pk>/settle/', TripGroupSettleView.as_view(), name='group-settle-slash'),
]
