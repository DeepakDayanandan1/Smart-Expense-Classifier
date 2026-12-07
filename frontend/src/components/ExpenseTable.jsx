import React, { useState } from 'react';
import {
  Trash2,
  Search,
  Receipt,
  CheckCircle,
  AlertCircle,
  FileSpreadsheet,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon
} from 'lucide-react';
import { deleteExpense, getExportCsvUrl, resolveMediaUrl } from '../api';

const CATEGORY_COLORS = {
  Food: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Travel: 'bg-slate-100 text-[#182230] border-slate-200',
  Utilities: 'bg-[#FBF7EE] text-[#7D591E] border-[#E6D4AD]',
  Shopping: 'bg-purple-50 text-purple-900 border-purple-200',
  Entertainment: 'bg-rose-50 text-rose-800 border-rose-200',
  Healthcare: 'bg-red-50 text-red-800 border-red-200',
  Groceries: 'bg-teal-50 text-teal-800 border-teal-200',
  Other: 'bg-stone-100 text-stone-700 border-stone-200'
};

export default function ExpenseTable({
  expenses = [],
  onExpenseDeleted,
  selectedCategory,
  onSelectCategory,
  currencySymbol = '₹'
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [activeReceiptPreview, setActiveReceiptPreview] = useState(null);

  const categories = [
    'All',
    'Food',
    'Travel',
    'Utilities',
    'Shopping',
    'Entertainment',
    'Healthcare',
    'Groceries',
    'Other'
  ];

  const filteredExpenses = expenses.filter((exp) => {
    const matchesCategory = selectedCategory === 'All' || exp.category === selectedCategory;
    const matchesSearch =
      searchTerm === '' ||
      exp.merchant.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (exp.notes && exp.notes.toLowerCase().includes(searchTerm.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (confirm('Delete this expense entry?')) {
      try {
        await deleteExpense(id);
        if (onExpenseDeleted) onExpenseDeleted();
      } catch {
        alert('Failed to delete expense.');
      }
    }
  };

  const handleExportCSV = () => {
    window.location.href = getExportCsvUrl();
  };

  return (
    <div className="w-full">
      <div className="bg-white rounded-2xl border border-[#E5DFD3] shadow-2xs overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-[#E8E3D9] flex items-center justify-between gap-2">
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#182230]">
              Recent Transactions
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
              {filteredExpenses.length} {filteredExpenses.length === 1 ? 'entry' : 'entries'} shown
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportCSV}
            title="Export all expenses to CSV"
            className="px-3.5 py-2 text-xs sm:text-sm font-medium text-[#182230] bg-[#FAF8F4] hover:bg-stone-100 border border-[#DDD7CC] rounded-xl inline-flex items-center gap-1.5 transition"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#9A7029]" />
            <span>Export CSV</span>
          </button>
        </div>

        {/* Filter & Search Bar */}
        <div className="p-4 sm:px-6 border-b border-stone-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#FAF8F4]/60">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => onSelectCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition ${
                  selectedCategory === cat
                    ? 'bg-[#182230] text-white shadow-2xs'
                    : 'bg-white border border-[#E5DFD3] hover:bg-stone-100 text-stone-600'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative sm:min-w-[230px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search merchant or item..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#DDD7CC] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500 bg-white"
            />
          </div>
        </div>

        {/* Rows */}
        <div className="divide-y divide-stone-100">
          {filteredExpenses.length === 0 ? (
            <div className="py-12 text-center text-stone-400">
              <Receipt className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm font-medium text-[#182230]">No expenses recorded</p>
              <p className="text-xs text-stone-400 mt-0.5">
                Snap a receipt photo or enter an expense above.
              </p>
            </div>
          ) : (
            filteredExpenses.map((expense) => {
              const isExpanded = expandedId === expense.id;
              const catBadgeStyle = CATEGORY_COLORS[expense.category] || CATEGORY_COLORS.Other;

              return (
                <div key={expense.id} className="hover:bg-[#FAF8F4]/70 transition-colors">
                  <div
                    onClick={() => setExpandedId(isExpanded ? null : expense.id)}
                    className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#FBF7EE] border border-[#E6D4AD] flex items-center justify-center font-semibold text-[#7D591E] text-sm shrink-0">
                        {expense.merchant.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-[#182230] text-sm sm:text-base flex items-center gap-1.5 truncate">
                          <span className="truncate">{expense.merchant}</span>
                          {expense.ocr_crosscheck_status === 'matched' && (
                            <span title="Total verified against receipt OCR">
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            </span>
                          )}
                          {expense.ocr_crosscheck_status === 'flagged' && (
                            <span title="Total differed from OCR candidate numbers">
                              <AlertCircle className="w-3.5 h-3.5 text-[#9A7029] shrink-0" />
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono">{expense.expense_date}</span>
                          <span className={`sm:hidden px-2 py-0.2 rounded-md border text-[11px] ${catBadgeStyle}`}>
                            {expense.category}
                          </span>
                          {expense.notes && (
                            <span className="truncate max-w-[140px] sm:max-w-xs text-stone-400">
                              • {expense.notes}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="hidden sm:block shrink-0">
                      <span className={`px-3 py-1 rounded-lg text-xs font-medium border ${catBadgeStyle}`}>
                        {expense.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
                      <div className="text-right">
                        <div className="font-mono font-semibold text-sm sm:text-base text-[#182230] tabular-nums">
                          {currencySymbol}{parseFloat(expense.total).toFixed(2)}
                        </div>
                        {parseFloat(expense.tax || 0) > 0 && (
                          <div className="text-[11px] font-mono text-stone-400 tabular-nums">
                            Tax {currencySymbol}{parseFloat(expense.tax).toFixed(2)}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => handleDelete(expense.id, e)}
                          title="Delete expense"
                          className="p-1.5 text-stone-400 hover:text-rose-700 rounded-lg hover:bg-rose-50 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <span className="text-stone-400">
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </span>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="px-5 sm:px-6 py-4 bg-[#FAF8F4] border-t border-stone-100 text-xs sm:text-sm text-stone-600 grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-0.5">
                        <span className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold block mb-1">
                          Amounts
                        </span>
                        <p>Total: <span className="font-mono font-semibold text-[#182230]">{currencySymbol}{parseFloat(expense.total).toFixed(2)}</span></p>
                        <p>Tax: <span className="font-mono text-[#182230]">{currencySymbol}{parseFloat(expense.tax || 0).toFixed(2)}</span></p>
                        <p>Subtotal: <span className="font-mono text-[#182230]">{currencySymbol}{(parseFloat(expense.total) - parseFloat(expense.tax || 0)).toFixed(2)}</span></p>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold block mb-1">
                          Details
                        </span>
                        <p>Confidence: <span className="font-mono">{Math.round((expense.confidence_score || 0.95) * 100)}%</span></p>
                        <p>Check: <span className="capitalize">{expense.ocr_crosscheck_status || 'matched'}</span></p>
                        <p className="truncate">Notes: {expense.notes || 'None'}</p>
                      </div>

                      <div>
                        <span className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold block mb-1">
                          Receipt Photo
                        </span>
                        {expense.image_url ? (
                          <button
                            type="button"
                            onClick={() => setActiveReceiptPreview(resolveMediaUrl(expense.image_url))}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#DDD7CC] text-[#7D591E] hover:bg-[#FBF7EE] font-medium transition"
                          >
                            <ImageIcon className="w-3.5 h-3.5" />
                            View Photo
                          </button>
                        ) : (
                          <span className="text-stone-400">No photo attached</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {activeReceiptPreview && (
        <div className="fixed inset-0 z-50 bg-[#182230]/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-2xl border border-[#E5DFD3]">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h4 className="font-serif text-lg font-semibold text-[#182230]">Receipt Photo</h4>
              <button
                type="button"
                onClick={() => setActiveReceiptPreview(null)}
                className="text-stone-500 hover:text-[#182230] text-xs px-2.5 py-1 rounded-lg hover:bg-stone-100"
              >
                Close
              </button>
            </div>
            <div className="py-4 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={activeReceiptPreview}
                alt="Receipt Document"
                className="max-h-[60vh] object-contain rounded-xl border border-[#E5DFD3]"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
