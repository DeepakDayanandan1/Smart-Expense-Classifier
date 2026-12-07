import React from 'react';
import { Receipt, Users, PieChart, User } from 'lucide-react';

function FinoraLogo({ className = 'w-9 h-9' }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#182230" />
      <rect x="1.5" y="1.5" width="33" height="33" rx="8.5" stroke="#D4B67B" strokeOpacity="0.3" />
      <path
        d="M11.5 9.5H24.5V12.8H15.2V17H22.2V20.2H15.2V26.5H11.5V9.5Z"
        fill="#E6D4AD"
      />
      <circle cx="24" cy="24.2" r="2.3" fill="#B5893D" />
    </svg>
  );
}

export default function Header({
  activeTab = 'expenses',
  onChangeTab,
  currencySymbol = '₹',
  onSelectCurrency,
  activeProfile,
  onOpenProfile,
  groupCount = 0
}) {
  const currencies = ['₹', '$', '€', '£'];

  const navItems = [
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'trips', label: 'Trip Planning', icon: Users, badge: groupCount > 0 ? groupCount : null },
    { id: 'budgets', label: 'Budgets', icon: PieChart }
  ];

  const initials = activeProfile?.full_name
    ? activeProfile.full_name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : null;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E8E3D9]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-3">
        {/* Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => onChangeTab('expenses')}
          className="flex items-center gap-3 text-left shrink-0 group"
        >
          <FinoraLogo className="w-9 h-9 shrink-0 shadow-xs rounded-[10px] transition-transform group-hover:scale-[1.03]" />
          <div>
            <span className="font-serif text-xl sm:text-2xl font-semibold text-[#182230] tracking-tight block leading-none">
              Finora
            </span>
            <span className="text-[11px] text-stone-500 tracking-wide hidden sm:block mt-0.5">
              Every Expense, Under Control.
            </span>
          </div>
        </button>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1 bg-[#FAF8F4] p-1 rounded-xl border border-[#E8E3D9]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 transition-all ${
                  active
                    ? 'bg-white text-[#182230] shadow-xs border border-[#E8E3D9]'
                    : 'text-stone-600 hover:text-[#182230]'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-[#9A7029]' : 'text-stone-400'}`} />
                <span>{item.label}</span>
                {item.badge !== null && item.badge !== undefined && (
                  <span className="px-1.5 py-0.2 text-[11px] font-mono rounded-full bg-[#FBF7EE] text-[#7D591E] border border-[#E6D4AD]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls: Currency + Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div
            className="flex items-center bg-[#FAF8F4] rounded-xl p-0.5 border border-[#E8E3D9] text-xs font-mono"
            role="group"
            aria-label="Currency selector"
          >
            {currencies.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => onSelectCurrency(sym)}
                className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                  currencySymbol === sym
                    ? 'bg-white font-semibold text-[#182230] shadow-2xs border border-[#E8E3D9]/70'
                    : 'text-stone-500 hover:text-[#182230]'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border border-[#DDD7CC] bg-white hover:bg-[#FAF8F4] transition text-sm font-medium text-[#182230] shadow-2xs"
          >
            {initials ? (
              <span
                className="w-6 h-6 rounded-lg text-white text-[11px] font-semibold flex items-center justify-center shrink-0"
                style={{ backgroundColor: activeProfile?.avatar_color || '#182230' }}
              >
                {initials}
              </span>
            ) : (
              <span className="w-6 h-6 rounded-lg bg-[#F4EBD6] text-[#7D591E] flex items-center justify-center shrink-0">
                <User className="w-3.5 h-3.5" />
              </span>
            )}
            <span className="hidden sm:inline truncate max-w-[120px]">
              {activeProfile?.full_name || 'Profile'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <div className="md:hidden border-t border-[#E8E3D9] bg-[#FAF8F4] px-3 py-1.5 flex items-center justify-around gap-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeTab(item.id)}
              className={`flex-1 py-2 px-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition ${
                active
                  ? 'bg-white text-[#182230] shadow-2xs border border-[#E8E3D9]'
                  : 'text-stone-500 hover:text-[#182230]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#9A7029]' : 'text-stone-400'}`} />
              <span>{item.label}</span>
              {item.badge !== null && item.badge !== undefined && (
                <span className="text-[10px] font-mono text-[#7D591E]">({item.badge})</span>
              )}
            </button>
          );
        })}
      </div>
    </header>
  );
}
