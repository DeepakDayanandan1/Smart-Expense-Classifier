import React, { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { Sliders } from 'lucide-react';
import { updateBudget } from '../api';

// Classy executive palette
const COLORS = [
  '#182230', // Midnight Ink
  '#B5893D', // Antique Gold
  '#155E42', // Deep Forest
  '#7C2D12', // Mahogany
  '#475569', // Steel Slate
  '#0F766E', // Deep Teal
  '#6D28D9', // Royal Plum
  '#78716C'  // Warm Stone
];

export default function CategoryChart({
  categoryStats = [],
  budgets = [],
  onBudgetUpdated,
  currencySymbol = '₹'
}) {
  const [editingBudget, setEditingBudget] = useState(null);
  const [newLimit, setNewLimit] = useState('');

  const totalSpend = categoryStats.reduce((sum, item) => sum + item.total_amount, 0);

  const chartData = categoryStats.map((item, index) => ({
    name: item.category,
    value: item.total_amount,
    percentage: totalSpend > 0 ? Math.round((item.total_amount / totalSpend) * 100) : 0,
    color: COLORS[index % COLORS.length]
  }));

  const handleOpenEdit = (budget) => {
    setEditingBudget(budget);
    setNewLimit(budget.monthly_limit.toString());
  };

  const handleSaveBudget = async () => {
    if (!editingBudget || !newLimit || isNaN(parseFloat(newLimit))) return;
    try {
      await updateBudget(editingBudget.category, parseFloat(newLimit));
      setEditingBudget(null);
      if (onBudgetUpdated) onBudgetUpdated();
    } catch {
      alert('Failed to update budget.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Category Spending Breakdown */}
      <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-stone-100">
          <div>
            <h4 className="font-serif text-xl font-semibold text-[#182230]">
              Spending by Category
            </h4>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">Share of logged expenses</p>
          </div>
          <span className="text-xs sm:text-sm font-mono font-semibold text-[#182230] bg-[#FAF8F4] px-3 py-1 rounded-xl border border-[#E5DFD3] tabular-nums">
            {currencySymbol}{totalSpend.toFixed(0)}
          </span>
        </div>

        <div className="h-60 w-full my-2">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value, name) => [
                    `${currencySymbol}${parseFloat(value).toFixed(2)}`,
                    name
                  ]}
                  contentStyle={{
                    backgroundColor: '#182230',
                    border: 'none',
                    borderRadius: '10px',
                    color: '#fff',
                    fontSize: '12px',
                    fontFamily: 'monospace'
                  }}
                  itemStyle={{ color: '#fff' }}
                />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-stone-400">
              No expense data yet
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-3 border-t border-stone-100">
          {chartData.map((item) => (
            <div
              key={item.name}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs border bg-[#FAF8F4] border-[#E5DFD3] text-[#182230]"
            >
              <span
                className="w-2 h-2 rounded-full inline-block"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.name}</span>
              <span className="font-mono font-semibold">{item.percentage}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Monthly Budgets */}
      <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 shadow-2xs">
        <div className="flex items-center justify-between pb-4 border-b border-stone-100">
          <div>
            <h4 className="font-serif text-xl font-semibold text-[#182230]">
              Monthly Budgets
            </h4>
            <p className="text-xs sm:text-sm text-stone-500 mt-0.5">Allowances & limits per category</p>
          </div>
          <span className="text-xs font-mono text-stone-400">Monthly</span>
        </div>

        <div className="space-y-4 mt-4">
          {budgets.map((b) => {
            let statusColor = 'bg-[#182230]';
            if (b.isExceeded) {
              statusColor = 'bg-rose-700';
            } else if (b.isWarning) {
              statusColor = 'bg-[#B5893D]';
            }

            return (
              <div key={b.category} className="group">
                <div className="flex items-center justify-between text-xs sm:text-sm mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#182230]">{b.category}</span>
                    {b.isExceeded && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                        Exceeded
                      </span>
                    )}
                    {b.isWarning && (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#FBF7EE] text-[#7D591E] border border-[#E6D4AD]">
                        Near Limit
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-stone-500 tabular-nums">
                      <strong className="text-[#182230]">{currencySymbol}{b.current_spend.toFixed(0)}</strong> / {currencySymbol}{b.monthly_limit.toFixed(0)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(b)}
                      title="Adjust budget limit"
                      className="p-1 text-stone-400 hover:text-[#182230] transition rounded hover:bg-stone-100"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-2 rounded-full transition-all duration-300 ${statusColor}`}
                    style={{ width: `${Math.min(b.percentage, 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Edit Budget Modal */}
      {editingBudget && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-[#E5DFD3]">
            <h4 className="font-serif text-xl font-semibold text-[#182230] mb-1">
              {editingBudget.category} Budget
            </h4>
            <p className="text-xs text-stone-500 mb-4">
              Set monthly limit in {currencySymbol}.
            </p>

            <div className="relative mb-5">
              <span className="absolute left-3.5 top-2.5 text-sm font-mono text-stone-400">
                {currencySymbol}
              </span>
              <input
                type="number"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
                className="w-full pl-8 pr-3.5 py-2.5 text-sm rounded-xl border border-[#DDD7CC] font-mono font-semibold text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setEditingBudget(null)}
                className="px-4 py-2 text-sm text-stone-600 hover:text-[#182230]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveBudget}
                className="px-4 py-2 text-sm font-medium bg-[#182230] hover:bg-[#101823] text-white rounded-xl"
              >
                Save Limit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
