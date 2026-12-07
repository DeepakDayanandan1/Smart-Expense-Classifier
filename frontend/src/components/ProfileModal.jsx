import React, { useState, useEffect } from 'react';
import { X, UserPlus, Check, Trash2, User } from 'lucide-react';
import { createProfile, updateProfile, deleteProfile } from '../api';
import SelectDropdown from './SelectDropdown';

const AVATAR_COLORS = [
  '#182230', // Midnight Ink
  '#7D591E', // Antique Gold
  '#155E42', // Emerald Pine
  '#7C2D12', // Rich Mahogany
  '#4C1D95', // Royal Plum
  '#334155', // Slate Charcoal
];

const CURRENCY_OPTIONS = [
  { value: '₹', label: '₹ INR', sublabel: 'Indian Rupee', badge: '₹' },
  { value: '$', label: '$ USD', sublabel: 'US Dollar', badge: '$' },
  { value: '€', label: '€ EUR', sublabel: 'Euro', badge: '€' },
  { value: '£', label: '£ GBP', sublabel: 'British Pound', badge: '£' },
];

export default function ProfileModal({
  isOpen,
  onClose,
  profiles = [],
  activeProfile,
  onProfileChanged
}) {
  const [mode, setMode] = useState('edit'); // 'edit' | 'create'
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    payment_handle: '',
    default_currency: '₹',
    monthly_budget_goal: '25000',
    avatar_color: '#182230',
    bio: ''
  });

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (activeProfile && mode === 'edit') {
      setForm({
        full_name: activeProfile.full_name || '',
        email: activeProfile.email || '',
        payment_handle: activeProfile.payment_handle || '',
        default_currency: activeProfile.default_currency || '₹',
        monthly_budget_goal: String(activeProfile.monthly_budget_goal || 25000),
        avatar_color: activeProfile.avatar_color || '#182230',
        bio: activeProfile.bio || ''
      });
    } else if (!activeProfile) {
      setMode('create');
      setForm({
        full_name: '',
        email: '',
        payment_handle: '',
        default_currency: '₹',
        monthly_budget_goal: '25000',
        avatar_color: '#182230',
        bio: ''
      });
    }
  }, [isOpen, activeProfile, mode]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.full_name.trim()) {
      setError('Please enter your name.');
      return;
    }
    setSaving(true);
    setError('');

    try {
      const payload = {
        ...form,
        full_name: form.full_name.trim(),
        monthly_budget_goal: parseFloat(form.monthly_budget_goal) || 25000,
        is_active: true
      };

      if (mode === 'edit' && activeProfile) {
        await updateProfile(activeProfile.id, payload);
      } else {
        await createProfile(payload);
      }

      if (onProfileChanged) await onProfileChanged();
      onClose();
    } catch (err) {
      setError(err.message || 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchProfile = async (profile) => {
    setSaving(true);
    try {
      await updateProfile(profile.id, { is_active: true });
      if (onProfileChanged) await onProfileChanged();
      setMode('edit');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Remove this profile?')) return;
    setSaving(true);
    try {
      await deleteProfile(id);
      if (onProfileChanged) await onProfileChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-[#E5DFD3] shadow-2xl max-w-lg w-full overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-[#E8E3D9] flex items-center justify-between bg-[#FAF8F4]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#F4EBD6] text-[#7D591E] flex items-center justify-center">
              <User className="w-4 h-4" />
            </div>
            <h3 className="font-serif text-xl font-semibold text-[#182230]">
              {mode === 'create' ? 'Create Profile' : 'Your Profile'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-[#182230] hover:bg-stone-200/60 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {profiles.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-stone-500">
                  Saved Profiles
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMode(mode === 'create' ? 'edit' : 'create');
                    if (mode === 'edit') {
                      setForm({
                        full_name: '',
                        email: '',
                        payment_handle: '',
                        default_currency: '₹',
                        monthly_budget_goal: '25000',
                        avatar_color: '#7D591E',
                        bio: ''
                      });
                    }
                  }}
                  className="text-xs font-medium text-[#9A7029] hover:text-[#7D591E] flex items-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{mode === 'create' ? 'Back to Active' : 'New Profile'}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {profiles.map((p) => {
                  const isCurrent = activeProfile?.id === p.id;
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center gap-2 pl-2 pr-2 py-1.5 rounded-xl border text-xs transition ${
                        isCurrent
                          ? 'bg-[#FBF7EE] border-[#D4B67B] text-[#182230] font-medium'
                          : 'bg-[#FAF8F4] border-[#E5DFD3] text-stone-600 hover:bg-stone-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSwitchProfile(p)}
                        className="flex items-center gap-1.5"
                      >
                        <span
                          className="w-5 h-5 rounded-md text-white text-[10px] font-semibold flex items-center justify-center"
                          style={{ backgroundColor: p.avatar_color || '#182230' }}
                        >
                          {p.full_name.charAt(0).toUpperCase()}
                        </span>
                        <span>{p.full_name}</span>
                        {isCurrent && <Check className="w-3 h-3 text-[#9A7029]" />}
                      </button>

                      {profiles.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDelete(p.id)}
                          title="Delete profile"
                          className="p-0.5 text-stone-400 hover:text-rose-700 rounded"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                name="finora_profile_name"
                autoComplete="off"
                required
                placeholder="e.g. Aarav Nair"
                value={form.full_name}
                onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-1 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="text"
                  inputMode="email"
                  name="finora_profile_contact_mail"
                  autoComplete="new-password"
                  placeholder="e.g. aarav.nair@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
              </div>
              {/* <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  UPI / Payment Handle
                </label>
                <input
                  type="text"
                  name="finora_profile_handle"
                  autoComplete="off"
                  placeholder="e.g. aarav@okaxis"
                  value={form.payment_handle}
                  onChange={(e) => setForm({ ...form, payment_handle: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
              </div> */}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Default Currency
                </label>
                <SelectDropdown
                  value={form.default_currency}
                  onChange={(val) => setForm({ ...form, default_currency: val })}
                  options={CURRENCY_OPTIONS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Monthly Budget Target
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={form.monthly_budget_goal}
                  onChange={(e) => setForm({ ...form, monthly_budget_goal: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-2">
                Avatar Color
              </label>
              <div className="flex items-center gap-2.5">
                {AVATAR_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setForm({ ...form, avatar_color: color })}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition ${
                      form.avatar_color === color ? 'ring-2 ring-offset-2 ring-[#182230]' : ''
                    }`}
                    style={{ backgroundColor: color }}
                  >
                    {form.avatar_color === color && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                ))}
              </div>
            </div>

            {/* <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Short Note / Role
              </label>
              <input
                type="text"
                autoComplete="off"
                placeholder="e.g. Weekend travels & household expenses"
                value={form.bio}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
              />
            </div> */}

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-stone-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-stone-600 hover:text-[#182230]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium transition disabled:opacity-50"
              >
                {saving ? 'Saving...' : mode === 'create' ? 'Save Profile' : 'Update Profile'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
