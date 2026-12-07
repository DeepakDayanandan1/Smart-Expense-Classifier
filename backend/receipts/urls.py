"""URL routes for the receipts API (matches existing React client endpoints)."""
from django.urls import path
from .views import (
    BudgetDetailView,
    BudgetListView,
    ConfirmExpenseView,
    ExpenseDetailView,
    ExpenseListView,
    ExportCSVView,
    ScanReceiptView,
)

urlpatterns = [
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
]
