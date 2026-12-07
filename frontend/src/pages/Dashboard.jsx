import React, { useState, useEffect, useCallback } from 'react';
import Header from '../components/Header';
import Footer from '../components/Footer';
import UploadReceipt from '../components/UploadReceipt';
import ExpenseTable from '../components/ExpenseTable';
import CategoryChart from '../components/CategoryChart';
import TripGroups from '../components/TripGroups';
import ProfileModal from '../components/ProfileModal';
import { getCookieConsent } from '../components/CookieConsent';
import {
  getExpenses,
  getBudgets,
  getProfiles,
  getTripGroups
} from '../api';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('expenses'); // 'expenses' | 'trips' | 'budgets'
  const [expenses, setExpenses] = useState([]);
  const [categoryStats, setCategoryStats] = useState([]);
  const [summary, setSummary] = useState({ totalSpent: 0, totalTax: 0, count: 0 });
  const [budgets, setBudgets] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');

  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [groupCount, setGroupCount] = useState(0);

  const [currencySymbol, setCurrencySymbol] = useState(() => {
    try {
      const consent = getCookieConsent();
      if (consent?.preferences) {
        return localStorage.getItem('finora_currency') || '₹';
      }
    } catch {
      // ignore
    }
    return '₹';
  });

  const handleSelectCurrency = (sym) => {
    setCurrencySymbol(sym);
    try {
      const consent = getCookieConsent();
      if (consent?.preferences) {
        localStorage.setItem('finora_currency', sym);
      }
    } catch {
      // ignore
    }
  };

  const fetchExpensesAndBudgets = useCallback(async () => {
    try {
      const [expData, budData] = await Promise.all([
        getExpenses({ category: selectedCategory }),
        getBudgets().catch(() => ({ budgets: [] }))
      ]);

      if (expData.success) {
        setExpenses(expData.expenses || []);
        setCategoryStats(expData.categoryStats || []);
        setSummary(expData.summary || { totalSpent: 0, totalTax: 0, count: 0 });
      }
      if (budData.success) {
        setBudgets(budData.budgets || []);
      }
    } catch (err) {
      console.error('Failed to load expenses:', err);
    }
  }, [selectedCategory]);

  const fetchProfilesAndGroups = useCallback(async () => {
    try {
      const [profData, grpData] = await Promise.all([
        getProfiles().catch(() => ({ profiles: [], activeProfile: null })),
        getTripGroups().catch(() => ({ groups: [] }))
      ]);

      if (profData.success) {
        setProfiles(profData.profiles || []);
        setActiveProfile(profData.activeProfile || null);
        if (profData.activeProfile?.default_currency) {
          setCurrencySymbol(profData.activeProfile.default_currency);
        }
      }
      if (grpData.success) {
        setGroupCount((grpData.groups || []).length);
      }
    } catch (err) {
      console.error('Failed to load profile/groups:', err);
    }
  }, []);

  useEffect(() => {
    fetchExpensesAndBudgets();
  }, [fetchExpensesAndBudgets]);

  useEffect(() => {
    fetchProfilesAndGroups();
  }, [fetchProfilesAndGroups]);

  const monthlyGoal = activeProfile?.monthly_budget_goal || 25000;
  const remainingGoal = Math.max(0, monthlyGoal - (summary.totalSpent || 0));

  const tabMeta = {
    expenses: {
      title: 'A Smarter Era of Money Management',
      subtitle: activeProfile?.full_name
        ? `Welcome back, ${activeProfile.full_name.split(' ')[0]}. Every Expense, Under Control.`
        : 'Every Expense, Under Control. Capture receipts, track taxes, and review spending.'
    },
    trips: {
      title: 'Shared Trips & Splits',
      subtitle: 'Create trip groups, add companions, and split every bill equally or by custom share.'
    },
    budgets: {
      title: 'Budgets & Insights',
      subtitle: 'Monitor category allocations and monthly spending allowances.'
    }
  };

  const currentMeta = tabMeta[activeTab] || tabMeta.expenses;

  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#182230] flex flex-col justify-between">
      <Header
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        currencySymbol={currencySymbol}
        onSelectCurrency={handleSelectCurrency}
        activeProfile={activeProfile}
        onOpenProfile={() => setShowProfileModal(true)}
        groupCount={groupCount}
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-8 w-full flex-1">
        {/* Clean Editorial Header + Summary Strip */}
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#182230] tracking-tight">
                {currentMeta.title}
              </h1>
              <p className="text-sm sm:text-base text-stone-500 mt-1.5">
                {activeProfile?.bio && activeTab === 'expenses'
                  ? activeProfile.bio
                  : currentMeta.subtitle}
              </p>
            </div>

            {!activeProfile && (
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                className="self-start sm:self-auto px-4 py-2 rounded-xl border border-[#DDD7CC] bg-white hover:bg-[#FBF7EE] text-xs sm:text-sm font-medium text-[#182230] transition shadow-2xs"
              >
                + Set up your profile
              </button>
            )}
          </div>

          {/* 4 Refined Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E5DFD3] shadow-2xs">
              <span className="text-xs uppercase tracking-wider text-stone-400 font-medium block">
                Total Spent
              </span>
              <div className="mt-1.5 text-xl sm:text-2xl font-mono font-semibold text-[#182230] tabular-nums truncate">
                {currencySymbol}{summary.totalSpent.toFixed(2)}
              </div>
              <span className="text-xs text-stone-500 mt-1 block">
                {summary.count} {summary.count === 1 ? 'receipt' : 'receipts'}
              </span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E5DFD3] shadow-2xs">
              <span className="text-xs uppercase tracking-wider text-stone-400 font-medium block">
                Tax Logged
              </span>
              <div className="mt-1.5 text-xl sm:text-2xl font-mono font-semibold text-[#182230] tabular-nums truncate">
                {currencySymbol}{summary.totalTax.toFixed(2)}
              </div>
              <span className="text-xs text-stone-500 mt-1 block">
                GST / VAT extracted
              </span>
            </div>

            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E5DFD3] shadow-2xs">
              <span className="text-xs uppercase tracking-wider text-stone-400 font-medium block">
                {activeProfile ? 'Monthly Remaining' : 'Active Categories'}
              </span>
              <div className="mt-1.5 text-xl sm:text-2xl font-mono font-semibold text-emerald-700 tabular-nums truncate">
                {activeProfile
                  ? `${currencySymbol}${remainingGoal.toFixed(0)}`
                  : categoryStats.length}
              </div>
              <span className="text-xs text-stone-500 mt-1 block">
                {activeProfile
                  ? `of ${currencySymbol}${Number(monthlyGoal).toFixed(0)} goal`
                  : 'Categories tracked'}
              </span>
            </div>

            <div
              onClick={() => setActiveTab('trips')}
              className="bg-white p-4 sm:p-5 rounded-2xl border border-[#E5DFD3] hover:border-[#D4B67B] shadow-2xs cursor-pointer transition group"
            >
              <span className="text-xs uppercase tracking-wider text-stone-400 font-medium block">
                Trip Groups
              </span>
              <div className="mt-1.5 text-xl sm:text-2xl font-mono font-semibold text-[#182230] tabular-nums">
                {groupCount}
              </div>
              <span className="text-xs text-[#9A7029] group-hover:underline mt-1 block font-medium">
                Manage & split bills →
              </span>
            </div>
          </div>
        </section>

        {/* Active Tab View */}
        {activeTab === 'expenses' && (
          <div className="space-y-8">
            <UploadReceipt
              onExpenseAdded={fetchExpensesAndBudgets}
              recentExpenses={expenses}
              currencySymbol={currencySymbol}
            />

            <ExpenseTable
              expenses={expenses}
              onExpenseDeleted={fetchExpensesAndBudgets}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              currencySymbol={currencySymbol}
            />
          </div>
        )}

        {activeTab === 'trips' && (
          <TripGroups
            currencySymbol={currencySymbol}
            activeProfile={activeProfile}
            onGroupsChanged={setGroupCount}
          />
        )}

        {activeTab === 'budgets' && (
          <CategoryChart
            categoryStats={categoryStats}
            budgets={budgets}
            onBudgetUpdated={fetchExpensesAndBudgets}
            currencySymbol={currencySymbol}
          />
        )}
      </main>

      <Footer />

      <ProfileModal
        isOpen={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        profiles={profiles}
        activeProfile={activeProfile}
        onProfileChanged={fetchProfilesAndGroups}
      />
    </div>
  );
}
