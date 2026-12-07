import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Plus,
  UserPlus,
  Receipt,
  CheckCircle2,
  ArrowRight,
  Trash2,
  X,
  UploadCloud,
  Loader2,
  Split,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  getTripGroups,
  createTripGroup,
  getTripGroupDetail,
  deleteTripGroup,
  addGroupMembers,
  deleteGroupMember,
  addGroupExpense,
  deleteGroupExpense,
  settleGroupBalance,
  scanReceipt,
  compressReceiptImage
} from '../api';
import SelectDropdown from './SelectDropdown';

const TRIP_CATEGORIES = [
  { value: 'Travel', label: 'Travel', badge: 'T' },
  { value: 'Food', label: 'Food & Dining', badge: 'F' },
  { value: 'Stay', label: 'Accommodation', badge: 'S' },
  { value: 'Tickets', label: 'Tickets & Activities', badge: 'A' },
  { value: 'Fuel', label: 'Fuel & Tolls', badge: 'G' },
  { value: 'Groceries', label: 'Groceries', badge: 'M' },
  { value: 'Other', label: 'Other', badge: 'O' }
];

const CURRENCY_OPTIONS = [
  { value: '₹', label: '₹ INR', badge: '₹' },
  { value: '$', label: '$ USD', badge: '$' },
  { value: '€', label: '€ EUR', badge: '€' },
  { value: '£', label: '£ GBP', badge: '£' }
];

export default function TripGroups({
  currencySymbol = '₹',
  activeProfile,
  onGroupsChanged
}) {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [groupDetail, setGroupDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create Group Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newGroupForm, setNewGroupForm] = useState({
    name: '',
    description: '',
    currency: currencySymbol,
    initialMembersText: ''
  });

  // Add Member Inline
  const [memberInput, setMemberInput] = useState('');
  const [memberContact, setMemberContact] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Add Trip Bill Modal
  const [showBillModal, setShowBillModal] = useState(false);
  const [scanningBill, setScanningBill] = useState(false);
  const [billForm, setBillForm] = useState({
    title: '',
    total: '',
    expense_date: new Date().toISOString().split('T')[0],
    category: 'Travel',
    paid_by_id: '',
    split_type: 'equal',
    participant_ids: [],
    custom_splits: {},
    notes: '',
    image_url: null
  });
  const [expandedBillId, setExpandedBillId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const billFileRef = useRef(null);

  const loadGroups = async (preferId = null) => {
    try {
      setLoading(true);
      const res = await getTripGroups();
      const list = res.groups || [];
      setGroups(list);
      if (onGroupsChanged) onGroupsChanged(list.length);

      const targetId = preferId || selectedGroupId || (list[0]?.id ?? null);
      if (targetId && list.some((g) => g.id === targetId)) {
        setSelectedGroupId(targetId);
        const detail = await getTripGroupDetail(targetId);
        setGroupDetail(detail.group);
      } else {
        setSelectedGroupId(null);
        setGroupDetail(null);
      }
    } catch (err) {
      setError(err.message || 'Failed to load trip groups.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  const handleSelectGroup = async (id) => {
    setSelectedGroupId(id);
    setError('');
    try {
      const detail = await getTripGroupDetail(id);
      setGroupDetail(detail.group);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    if (!newGroupForm.name.trim()) return;
    setSubmitting(true);
    setError('');

    try {
      const parsedMembers = newGroupForm.initialMembersText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({
          name,
          is_self: Boolean(
            activeProfile?.full_name &&
              name.toLowerCase() === activeProfile.full_name.toLowerCase()
          )
        }));

      const res = await createTripGroup({
        name: newGroupForm.name.trim(),
        description: newGroupForm.description.trim(),
        currency: newGroupForm.currency || currencySymbol,
        members: parsedMembers
      });

      setShowCreateModal(false);
      setNewGroupForm({
        name: '',
        description: '',
        currency: currencySymbol,
        initialMembersText: ''
      });
      await loadGroups(res.group?.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddProfileToNewGroup = () => {
    if (!activeProfile?.full_name) return;
    const current = newGroupForm.initialMembersText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!current.some((n) => n.toLowerCase() === activeProfile.full_name.toLowerCase())) {
      current.unshift(activeProfile.full_name);
      setNewGroupForm({ ...newGroupForm, initialMembersText: current.join(', ') });
    }
  };

  const handleAddMemberToActiveGroup = async (e) => {
    e.preventDefault();
    if (!groupDetail || !memberInput.trim()) return;
    setAddingMember(true);
    setError('');

    try {
      const names = memberInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const members = names.map((n, idx) => ({
        name: n,
        contact: idx === 0 ? memberContact.trim() : '',
        is_self: Boolean(
          activeProfile?.full_name &&
            n.toLowerCase() === activeProfile.full_name.toLowerCase()
        )
      }));

      const res = await addGroupMembers(groupDetail.id, members);
      setGroupDetail(res.group);
      setMemberInput('');
      setMemberContact('');
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingMember(false);
    }
  };

  const handleAddMeDirectly = async () => {
    if (!groupDetail || !activeProfile?.full_name) return;
    setAddingMember(true);
    setError('');
    try {
      const res = await addGroupMembers(groupDetail.id, [
        {
          name: activeProfile.full_name,
          contact: activeProfile.payment_handle || activeProfile.email || '',
          is_self: true
        }
      ]);
      setGroupDetail(res.group);
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setAddingMember(false);
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!groupDetail) return;
    try {
      const res = await deleteGroupMember(groupDetail.id, memberId);
      setGroupDetail(res.group);
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const openBillModal = () => {
    if (!groupDetail || groupDetail.members.length === 0) {
      setError('Add at least one person to the group before logging a bill.');
      return;
    }
    const allIds = groupDetail.members.map((m) => m.id);
    const selfMember = groupDetail.members.find((m) => m.is_self) || groupDetail.members[0];
    setBillForm({
      title: '',
      total: '',
      expense_date: new Date().toISOString().split('T')[0],
      category: 'Travel',
      paid_by_id: String(selfMember.id),
      split_type: 'equal',
      participant_ids: allIds,
      custom_splits: {},
      notes: '',
      image_url: null
    });
    setShowBillModal(true);
  };

  const handleScanTripReceipt = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;
    setScanningBill(true);
    setError('');
    try {
      const file = await compressReceiptImage(rawFile);
      const fd = new FormData();
      fd.append('receipt', file);
      const res = await scanReceipt(fd, false);
      if (res.success && res.data) {
        setBillForm((prev) => ({
          ...prev,
          title: res.data.merchant || prev.title,
          total: String(res.data.total || prev.total),
          expense_date: res.data.date || prev.expense_date,
          category: res.data.category || prev.category,
          notes: res.data.notes || prev.notes,
          image_url: res.data.imageUrl || null
        }));
      }
    } catch (err) {
      setError(err.message || 'Could not scan bill photo. You can enter it manually.');
    } finally {
      setScanningBill(false);
    }
  };

  const toggleParticipant = (memberId) => {
    setBillForm((prev) => {
      const exists = prev.participant_ids.includes(memberId);
      const next = exists
        ? prev.participant_ids.filter((id) => id !== memberId)
        : [...prev.participant_ids, memberId];
      return { ...prev, participant_ids: next };
    });
  };

  const handleAddGroupBill = async (e) => {
    e.preventDefault();
    if (!groupDetail) return;
    if (!billForm.title.trim() || !billForm.total || parseFloat(billForm.total) <= 0) {
      setError('Enter a description and a valid amount.');
      return;
    }
    if (billForm.participant_ids.length === 0) {
      setError('Select at least one person to split this bill with.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await addGroupExpense(groupDetail.id, {
        title: billForm.title.trim(),
        total: parseFloat(billForm.total),
        expense_date: billForm.expense_date,
        category: billForm.category,
        paid_by_id: parseInt(billForm.paid_by_id, 10),
        split_type: billForm.split_type,
        participant_ids: billForm.participant_ids,
        custom_splits: billForm.custom_splits,
        notes: billForm.notes,
        image_url: billForm.image_url
      });
      setGroupDetail(res.group);
      setShowBillModal(false);
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBill = async (expId) => {
    if (!groupDetail || !confirm('Remove this bill from the trip?')) return;
    try {
      const res = await deleteGroupExpense(groupDetail.id, expId);
      setGroupDetail(res.group);
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleSettleUp = async (settlement) => {
    if (!groupDetail) return;
    try {
      const res = await settleGroupBalance(groupDetail.id, {
        from_member_id: settlement.from_member_id,
        to_member_id: settlement.to_member_id,
        amount: settlement.amount,
        notes: 'Settled in Finora'
      });
      setGroupDetail(res.group);
      await loadGroups(groupDetail.id);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteGroup = async (id) => {
    if (!confirm('Delete this trip group and all its bills?')) return;
    try {
      await deleteTripGroup(id);
      await loadGroups();
    } catch (err) {
      setError(err.message);
    }
  };

  const sym = groupDetail?.currency || currencySymbol;
  const perPersonEqual =
    billForm.total && billForm.participant_ids.length > 0
      ? (parseFloat(billForm.total) / billForm.participant_ids.length).toFixed(2)
      : '0.00';

  const selfAlreadyInGroup =
    activeProfile?.full_name &&
    groupDetail?.members?.some(
      (m) => m.name.toLowerCase() === activeProfile.full_name.toLowerCase()
    );

  const memberDropdownOptions = (groupDetail?.members || []).map((m) => ({
    value: String(m.id),
    label: m.name,
    badge: m.name.charAt(0).toUpperCase()
  }));

  return (
    <div className="space-y-6">
      {/* Top Action Card */}
      <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#182230]">
            Trip Planning & Group Splits
          </h2>
          <p className="text-sm sm:text-base text-stone-500 mt-1">
            Organize group trips, add friends manually, and split every bill equally or by custom share.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setNewGroupForm({
              name: '',
              description: '',
              currency: currencySymbol,
              initialMembersText: activeProfile?.full_name || ''
            });
            setShowCreateModal(true);
          }}
          className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4 text-[#E6D4AD]" />
          <span>New Trip Group</span>
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-800 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="text-rose-500 hover:text-rose-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loading && groups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5DFD3] p-12 text-center text-sm text-stone-500">
          Loading trip groups...
        </div>
      ) : groups.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E5DFD3] p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FBF7EE] border border-[#E6D4AD] flex items-center justify-center text-[#9A7029] mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h3 className="font-serif text-xl font-semibold text-[#182230]">No trip groups yet</h3>
            <p className="text-sm text-stone-500">
              Start a group for your next trip, dinner, or shared stay, add friends manually, and split bills fairly.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setNewGroupForm({
                name: '',
                description: '',
                currency: currencySymbol,
                initialMembersText: activeProfile?.full_name || ''
              });
              setShowCreateModal(true);
            }}
            className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium inline-flex items-center gap-2 transition"
          >
            <Plus className="w-4 h-4 text-[#E6D4AD]" />
            <span>Create First Group</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Groups List */}
          <div className="lg:col-span-4 space-y-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-500 px-1 block">
              Your Trips ({groups.length})
            </span>

            <div className="space-y-2.5">
              {groups.map((g) => {
                const active = g.id === selectedGroupId;
                return (
                  <div
                    key={g.id}
                    onClick={() => handleSelectGroup(g.id)}
                    className={`p-4 rounded-2xl border cursor-pointer transition flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-white border-[#182230] ring-1 ring-[#182230]/10 shadow-sm'
                        : 'bg-white/85 border-[#E5DFD3] hover:border-[#C7BFA9]'
                    }`}
                  >
                    <div className="min-w-0">
                      <h4 className="text-base font-semibold text-[#182230] truncate">
                        {g.name}
                      </h4>
                      <p className="text-xs text-stone-500 mt-1">
                        {g.member_count} {g.member_count === 1 ? 'person' : 'people'} • {g.expense_count}{' '}
                        {g.expense_count === 1 ? 'bill' : 'bills'}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold text-base text-[#182230] tabular-nums">
                        {g.currency}{Number(g.total_spend || 0).toFixed(0)}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteGroup(g.id);
                        }}
                        title="Delete group"
                        className="text-xs text-stone-400 hover:text-rose-700 mt-1"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Active Group Detail */}
          {groupDetail && (
            <div className="lg:col-span-8 space-y-6">
              {/* Group Summary & Members Card */}
              <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 space-y-5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-100">
                  <div>
                    <h3 className="font-serif text-2xl sm:text-3xl font-semibold text-[#182230]">
                      {groupDetail.name}
                    </h3>
                    {groupDetail.description && (
                      <p className="text-sm text-stone-500 mt-1">{groupDetail.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-left sm:text-right">
                      <span className="text-xs uppercase tracking-wider text-stone-400 block">
                        Trip Total
                      </span>
                      <span className="font-mono text-xl sm:text-2xl font-semibold text-[#182230] tabular-nums">
                        {sym}{Number(groupDetail.total_spend || 0).toFixed(2)}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={openBillModal}
                      className="px-4 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium inline-flex items-center gap-2 transition shrink-0"
                    >
                      <Receipt className="w-4 h-4 text-[#E6D4AD]" />
                      <span>Add Trip Bill</span>
                    </button>
                  </div>
                </div>

                {/* Members Section */}
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-sm font-semibold text-[#182230]">
                      Travellers & Members ({groupDetail.members.length})
                    </span>
                    {activeProfile?.full_name && !selfAlreadyInGroup && (
                      <button
                        type="button"
                        onClick={handleAddMeDirectly}
                        disabled={addingMember}
                        className="text-sm font-medium text-[#9A7029] hover:text-[#7D591E]"
                      >
                        + Add {activeProfile.full_name} (You)
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {groupDetail.members.map((m) => (
                      <span
                        key={m.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] text-sm text-[#182230]"
                      >
                        <span className="w-5 h-5 rounded-md bg-[#182230] text-[#E6D4AD] text-[11px] font-semibold flex items-center justify-center">
                          {m.name.charAt(0).toUpperCase()}
                        </span>
                        <span className="font-medium">{m.name}</span>
                        {m.is_self && (
                          <span className="text-xs text-[#9A7029] font-medium">(You)</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.id)}
                          title="Remove member"
                          className="text-stone-400 hover:text-rose-700 ml-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>

                  {/* Manual Add Member Form */}
                  <form
                    onSubmit={handleAddMemberToActiveGroup}
                    className="flex flex-col sm:flex-row gap-2.5 pt-1"
                  >
                    <input
                      type="text"
                      placeholder="Add people, e.g. Meera, Rohan, Maya"
                      value={memberInput}
                      onChange={(e) => setMemberInput(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                    />
                    <input
                      type="text"
                      placeholder="UPI / email (optional)"
                      value={memberContact}
                      onChange={(e) => setMemberContact(e.target.value)}
                      className="sm:w-48 px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                    />
                    <button
                      type="submit"
                      disabled={addingMember || !memberInput.trim()}
                      className="px-4 py-2.5 rounded-xl border border-[#DDD7CC] bg-white hover:bg-[#FAF8F4] text-[#182230] text-sm font-medium inline-flex items-center justify-center gap-2 transition disabled:opacity-50 shrink-0"
                    >
                      <UserPlus className="w-4 h-4 text-[#9A7029]" />
                      <span>Add to Group</span>
                    </button>
                  </form>
                </div>
              </div>

              {/* Balances & Settlements Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 space-y-3.5 shadow-2xs">
                  <h4 className="font-serif text-xl font-semibold text-[#182230]">
                    Member Balances
                  </h4>
                  {groupDetail.balances.length === 0 ? (
                    <p className="text-sm text-stone-400">Add members to track balances.</p>
                  ) : (
                    <div className="divide-y divide-stone-100">
                      {groupDetail.balances.map((b) => {
                        const isPos = b.net_balance > 0.01;
                        const isNeg = b.net_balance < -0.01;
                        return (
                          <div key={b.member_id} className="py-3 flex items-center justify-between gap-2 text-sm">
                            <div className="min-w-0">
                              <div className="font-semibold text-[#182230] truncate">{b.name}</div>
                              <div className="text-xs text-stone-500 font-mono tabular-nums mt-0.5">
                                Paid {sym}{b.paid.toFixed(2)} • Share {sym}{b.share.toFixed(2)}
                              </div>
                            </div>
                            <div
                              className={`font-mono font-semibold text-sm sm:text-base tabular-nums shrink-0 ${
                                isPos
                                  ? 'text-emerald-700'
                                  : isNeg
                                  ? 'text-rose-700'
                                  : 'text-stone-400'
                              }`}
                            >
                              {isPos
                                ? `+${sym}${b.net_balance.toFixed(2)}`
                                : isNeg
                                ? `-${sym}${Math.abs(b.net_balance).toFixed(2)}`
                                : 'Settled'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-white rounded-2xl border border-[#E5DFD3] p-5 sm:p-6 space-y-3.5 shadow-2xs">
                  <h4 className="font-serif text-xl font-semibold text-[#182230]">
                    Suggested Settlements
                  </h4>
                  {groupDetail.settlements.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                      <CheckCircle2 className="w-7 h-7 text-emerald-700 mx-auto" />
                      <p className="text-sm font-medium text-[#182230]">All balances are settled</p>
                      <p className="text-xs text-stone-400">No pending transfers in this group.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {groupDetail.settlements.map((s, idx) => (
                        <div
                          key={`${s.from_member_id}-${s.to_member_id}-${idx}`}
                          className="p-3.5 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4] flex items-center justify-between gap-2 text-sm"
                        >
                          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="font-semibold text-[#182230]">{s.from_name}</span>
                            <ArrowRight className="w-4 h-4 text-[#9A7029] shrink-0" />
                            <span className="font-semibold text-[#182230]">{s.to_name}</span>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-semibold text-[#182230] tabular-nums">
                              {sym}{s.amount.toFixed(2)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSettleUp(s)}
                              className="px-3 py-1.5 rounded-lg bg-[#182230] hover:bg-[#101823] text-white text-xs font-medium transition"
                            >
                              Settle
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Group Bills List */}
              <div className="bg-white rounded-2xl border border-[#E5DFD3] overflow-hidden shadow-2xs">
                <div className="px-5 sm:px-6 py-4 border-b border-[#E8E3D9] flex items-center justify-between">
                  <h4 className="font-serif text-xl font-semibold text-[#182230]">
                    Trip Bills ({groupDetail.expenses.length})
                  </h4>
                  <span className="text-xs text-stone-400">
                    Click a bill to inspect split shares
                  </span>
                </div>

                {groupDetail.expenses.length === 0 ? (
                  <div className="py-12 text-center text-sm text-stone-400">
                    No bills added to this trip yet. Click "Add Trip Bill" above.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {groupDetail.expenses.map((exp) => {
                      const expanded = expandedBillId === exp.id;
                      return (
                        <div key={exp.id} className="hover:bg-[#FAF8F4]/70 transition">
                          <div
                            onClick={() => setExpandedBillId(expanded ? null : exp.id)}
                            className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-base font-medium text-[#182230] truncate">
                                  {exp.title}
                                </span>
                                {exp.is_settlement && (
                                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FBF7EE] text-[#7D591E] border border-[#E6D4AD] font-medium">
                                    Settlement
                                  </span>
                                )}
                              </div>
                              <p className="text-xs sm:text-sm text-stone-500 mt-1">
                                {exp.expense_date} • Paid by{' '}
                                <strong className="text-[#182230]">{exp.paid_by_name}</strong> •{' '}
                                {exp.is_settlement
                                  ? 'Direct transfer'
                                  : `${exp.split_type === 'equal' ? 'Split equally' : 'Custom split'} (${exp.splits.length})`}
                              </p>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <span className="font-mono font-semibold text-base text-[#182230] tabular-nums">
                                {sym}{Number(exp.total).toFixed(2)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteBill(exp.id);
                                }}
                                title="Delete bill"
                                className="p-1.5 text-stone-400 hover:text-rose-700 rounded-lg"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                              {expanded ? (
                                <ChevronUp className="w-4 h-4 text-stone-400" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-stone-400" />
                              )}
                            </div>
                          </div>

                          {expanded && (
                            <div className="px-5 sm:px-6 py-3.5 bg-[#FAF8F4] border-t border-stone-100 text-xs sm:text-sm">
                              <div className="flex flex-wrap gap-2">
                                {exp.splits.map((sp) => (
                                  <span
                                    key={sp.member_id}
                                    className="px-3 py-1.5 rounded-lg bg-white border border-[#E5DFD3] text-[#182230] font-mono text-xs"
                                  >
                                    {sp.member_name}: {sym}{Number(sp.owed_amount).toFixed(2)}
                                  </span>
                                ))}
                              </div>
                              {exp.notes && (
                                <p className="text-xs text-stone-500 mt-2">{exp.notes}</p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* CREATE TRIP GROUP MODAL */}
      {/* ======================================================== */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-[#E5DFD3] shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-stone-100">
              <h3 className="font-serif text-xl font-semibold text-[#182230]">
                Create Trip Group
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-stone-400 hover:text-[#182230]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1.5">
                  Group / Trip Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Coastal Drive, Cabin Weekend, Team Dinner"
                  value={newGroupForm.name}
                  onChange={(e) => setNewGroupForm({ ...newGroupForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Description
                  </label>
                  <input
                    type="text"
                    placeholder="Optional notes"
                    value={newGroupForm.description}
                    onChange={(e) =>
                      setNewGroupForm({ ...newGroupForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Currency
                  </label>
                  <SelectDropdown
                    value={newGroupForm.currency}
                    onChange={(val) => setNewGroupForm({ ...newGroupForm, currency: val })}
                    options={CURRENCY_OPTIONS}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-stone-700">
                    Members (comma-separated)
                  </label>
                  {activeProfile?.full_name && (
                    <button
                      type="button"
                      onClick={handleAddProfileToNewGroup}
                      className="text-xs font-medium text-[#9A7029] hover:underline"
                    >
                      + Include {activeProfile.full_name}
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  placeholder="e.g. Aarav, Meera, Rohan, Maya, Kabir"
                  value={newGroupForm.initialMembersText}
                  onChange={(e) =>
                    setNewGroupForm({ ...newGroupForm, initialMembersText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                />
                <p className="text-xs text-stone-400 mt-1">
                  You can add more people anytime later.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm text-stone-600 hover:text-[#182230]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium transition disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ADD TRIP BILL MODAL */}
      {/* ======================================================== */}
      {showBillModal && groupDetail && (
        <div className="fixed inset-0 z-50 bg-[#182230]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E5DFD3] shadow-2xl max-w-lg w-full overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-[#E8E3D9] flex items-center justify-between bg-[#FAF8F4]">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#182230]">
                  Add Bill to {groupDetail.name}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Scan a receipt or enter amount to split equally across the group.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBillModal(false)}
                className="text-stone-400 hover:text-[#182230]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddGroupBill} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
              <input
                ref={billFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleScanTripReceipt}
              />
              <button
                type="button"
                disabled={scanningBill}
                onClick={() => billFileRef.current?.click()}
                className="w-full py-2.5 px-3.5 rounded-xl border border-dashed border-[#D4B67B] bg-[#FBF7EE] hover:bg-[#F4EBD6]/70 text-xs sm:text-sm font-medium text-[#7D591E] flex items-center justify-center gap-2 transition"
              >
                {scanningBill ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#9A7029]" />
                    <span>Reading receipt with OpenCV OCR...</span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-4 h-4 text-[#9A7029]" />
                    <span>Optional: Scan receipt photo to auto-fill bill</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Bill / Merchant *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Resort Stay, Dinner, Fuel"
                    value={billForm.title}
                    onChange={(e) => setBillForm({ ...billForm, title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230] placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">
                    Total Amount ({sym}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="1200.00"
                    value={billForm.total}
                    onChange={(e) => setBillForm({ ...billForm, total: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD7CC] text-sm font-mono font-semibold text-[#182230] focus:outline-none focus:ring-2 focus:ring-gold-500/20 focus:border-gold-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Paid By</label>
                  <SelectDropdown
                    value={billForm.paid_by_id}
                    onChange={(val) => setBillForm({ ...billForm, paid_by_id: val })}
                    options={memberDropdownOptions}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Date</label>
                  <input
                    type="date"
                    value={billForm.expense_date}
                    onChange={(e) => setBillForm({ ...billForm, expense_date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#DDD7CC] text-sm text-[#182230]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-700 mb-1.5">Category</label>
                  <SelectDropdown
                    value={billForm.category}
                    onChange={(val) => setBillForm({ ...billForm, category: val })}
                    options={TRIP_CATEGORIES}
                  />
                </div>
              </div>

              <div className="space-y-3 pt-2 border-t border-stone-100">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#182230] flex items-center gap-1.5">
                    <Split className="w-4 h-4 text-[#9A7029]" />
                    Split Method
                  </span>
                  <div className="flex items-center bg-[#FAF8F4] p-1 rounded-xl border border-[#E5DFD3] text-xs">
                    <button
                      type="button"
                      onClick={() => setBillForm({ ...billForm, split_type: 'equal' })}
                      className={`px-3 py-1 rounded-lg transition ${
                        billForm.split_type === 'equal'
                          ? 'bg-white font-semibold text-[#182230] shadow-2xs'
                          : 'text-stone-500'
                      }`}
                    >
                      Split Equally
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillForm({ ...billForm, split_type: 'custom' })}
                      className={`px-3 py-1 rounded-lg transition ${
                        billForm.split_type === 'custom'
                          ? 'bg-white font-semibold text-[#182230] shadow-2xs'
                          : 'text-stone-500'
                      }`}
                    >
                      Custom Amounts
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {groupDetail.members.map((m) => {
                    const checked = billForm.participant_ids.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-[#E5DFD3] bg-[#FAF8F4]/70 text-sm"
                      >
                        <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParticipant(m.id)}
                            className="w-4 h-4 accent-[#182230] rounded"
                          />
                          <span className="font-medium text-[#182230]">{m.name}</span>
                        </label>

                        {billForm.split_type === 'equal' ? (
                          <span className="font-mono text-stone-700 tabular-nums">
                            {checked ? `${sym}${perPersonEqual}` : `${sym}0.00`}
                          </span>
                        ) : (
                          <input
                            type="number"
                            step="0.01"
                            disabled={!checked}
                            placeholder="0.00"
                            value={billForm.custom_splits[m.id] ?? ''}
                            onChange={(e) =>
                              setBillForm({
                                ...billForm,
                                custom_splits: {
                                  ...billForm.custom_splits,
                                  [m.id]: e.target.value
                                }
                              })
                            }
                            className="w-28 px-2.5 py-1.5 rounded-lg border border-[#DDD7CC] text-right font-mono text-sm disabled:opacity-40"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {billForm.split_type === 'equal' && (
                  <p className="text-xs font-mono text-[#7D591E] bg-[#FBF7EE] border border-[#E6D4AD] px-3.5 py-2 rounded-xl">
                    Equal split: {sym}{perPersonEqual} each across {billForm.participant_ids.length} selected{' '}
                    {billForm.participant_ids.length === 1 ? 'person' : 'people'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowBillModal(false)}
                  className="px-4 py-2 text-sm text-stone-600 hover:text-[#182230]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#182230] hover:bg-[#101823] text-white text-sm font-medium transition disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save & Split Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
