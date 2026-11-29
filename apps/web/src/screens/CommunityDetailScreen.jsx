import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Users,
  Globe,
  Lock,
  KeyRound,
  ShieldCheck,
  Check,
  X,
  LogOut,
  RefreshCw,
  Trash2,
  MapPin,
  Package,
  Award,
  FileText,
  Edit3,
  Plus,
  Star,
} from 'lucide-react';
import { formatPaise, BUSINESS_CONFIG } from '@borrowloop/shared';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MapArea } from '../components/MapArea.jsx';
import { DetailPageSkeleton } from '../components/Skeleton.jsx';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'items', label: 'Items' },
  { id: 'members', label: 'Members' },
  { id: 'rules', label: 'Community Rules' },
];

export function CommunityDetailScreen({ communityId, onBack, onSelectItem, onCreateItem }) {
  const { user } = useAuth();
  const [community, setCommunity] = useState(null);
  const [items, setItems] = useState([]);
  const [members, setMembers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Invite code input dialog
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inputInviteCode, setInputInviteCode] = useState('');

  // Transfer ownership dialog
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [newOwnerId, setNewOwnerId] = useState('');

  // Edit community dialog (Admin/Owner only)
  const [showEditModal, setShowEditModal] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    category: 'Neighborhood',
    city: '',
    locality: '',
    type: 'public',
    membershipApproval: 'auto',
    rules: '',
    maxMembers: '',
  });
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/communities/${communityId}`);
      const comm = data.community;
      setCommunity(comm);

      const canViewPrivateContent =
        comm.type === 'public' || comm.membershipStatus === 'active' || comm.userRole === 'owner';

      if (canViewPrivateContent) {
        const itemsRes = await apiRequest(`/communities/${communityId}/items`).catch(() => ({
          items: [],
        }));
        setItems(itemsRes.items || []);
      } else {
        setItems([]);
      }

      if (comm.membershipStatus === 'active') {
        const memRes = await apiRequest(`/communities/${communityId}/members`).catch(() => ({
          members: [],
        }));
        setMembers(memRes.members || []);

        if (comm.userRole === 'owner') {
          const reqRes = await apiRequest(`/communities/${communityId}/requests`).catch(() => ({
            requests: [],
          }));
          setRequests(reqRes.requests || []);
        }
      } else {
        setMembers([]);
        setRequests([]);
      }
    } catch (err) {
      setError(toFriendlyErrorMessage(err, 'Failed to load community details'));
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openEditModal = () => {
    if (!community) return;
    setEditForm({
      name: community.name || '',
      description: community.description || '',
      category: community.category || 'Neighborhood',
      city: community.city || '',
      locality: community.locality || '',
      type: community.type || 'public',
      membershipApproval: community.membershipApproval || 'auto',
      rules: community.rules || '',
      maxMembers: community.maxMembers ? String(community.maxMembers) : '',
    });
    setEditError('');
    setShowEditModal(true);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setEditSaving(true);
    setEditError('');
    try {
      await apiRequest(`/communities/${communityId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name.trim(),
          description: editForm.description.trim(),
          category: editForm.category,
          city: editForm.city.trim(),
          locality: editForm.locality.trim(),
          type: editForm.type,
          membershipApproval: editForm.membershipApproval,
          rules: editForm.rules.trim(),
          maxMembers: editForm.maxMembers !== '' ? Number(editForm.maxMembers) : null,
        }),
      });
      setShowEditModal(false);
      await loadData();
    } catch (err) {
      setEditError(toFriendlyErrorMessage(err, 'Failed to update community settings'));
    } finally {
      setEditSaving(false);
    }
  };

  const handleJoin = async (inviteCodeToUse) => {
    setActionLoading(true);
    try {
      await apiRequest(`/communities/${communityId}/join`, {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCodeToUse }),
      });
      setShowInviteModal(false);
      setInputInviteCode('');
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to join community');
    } finally {
      setActionLoading(false);
    }
  };

  const handleLeave = async () => {
    if (!confirm('Are you sure you want to leave this community?')) return;
    setActionLoading(true);
    try {
      await apiRequest(`/communities/${communityId}/join`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to leave community');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelRequest = async () => {
    setActionLoading(true);
    try {
      await apiRequest(`/communities/${communityId}/requests/me`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to cancel request');
    } finally {
      setActionLoading(false);
    }
  };

  const handleApprove = async (userId) => {
    try {
      await apiRequest(`/communities/${communityId}/requests/${userId}/approve`, {
        method: 'POST',
      });
      setRequests((prev) => prev.filter((r) => r.user._id !== userId));
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to approve request');
    }
  };

  const handleReject = async (userId) => {
    try {
      await apiRequest(`/communities/${communityId}/requests/${userId}/reject`, { method: 'POST' });
      setRequests((prev) => prev.filter((r) => r.user._id !== userId));
    } catch (err) {
      alert(err.message || 'Failed to reject request');
    }
  };

  const handleRemoveMember = async (userId) => {
    if (!confirm('Remove this member from the community? They will be blocked from re-joining.'))
      return;
    try {
      await apiRequest(`/communities/${communityId}/members/${userId}`, { method: 'DELETE' });
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to remove member');
    }
  };

  const handleRegenerateCode = async () => {
    try {
      const data = await apiRequest(`/communities/${communityId}/invite-code`, { method: 'POST' });
      setCommunity((prev) => ({ ...prev, inviteCode: data.inviteCode }));
      alert('Invite code regenerated!');
    } catch (err) {
      alert(err.message || 'Failed to regenerate code');
    }
  };

  const handleTransfer = async () => {
    if (!newOwnerId) return;
    try {
      await apiRequest(`/communities/${communityId}/transfer-owner`, {
        method: 'POST',
        body: JSON.stringify({ newOwnerId }),
      });
      setShowTransferModal(false);
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to transfer ownership');
    }
  };

  const handleDeleteCommunity = async () => {
    if (!confirm('Permanently delete this community? This cannot be undone.')) return;
    try {
      await apiRequest(`/communities/${communityId}`, { method: 'DELETE' });
      onBack();
    } catch (err) {
      alert(err.message || 'Failed to delete community');
    }
  };

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (error || !community) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
        <div className="bg-white border border-neutral-200 rounded-3xl p-8 space-y-3 shadow-xs">
          <h2 className="text-xl font-heading font-bold text-black">Community unavailable</h2>
          <p className="text-sm text-neutral-500">
            {error || 'This community could not be found.'}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-black text-white rounded-xl text-xs font-bold hover:bg-neutral-800 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Communities</span>
          </button>
        </div>
      </div>
    );
  }

  const isMember = community.membershipStatus === 'active';
  const isPending = community.membershipStatus === 'pending';
  const isOwner = community.userRole === 'owner';
  const isPrivateRestricted = community.type === 'private' && !isMember && !isOwner;
  const fullLocation = [community.locality, community.city, community.state, community.country]
    .filter(Boolean)
    .join(', ');

  const renderItemCard = (item) => {
    const cardImg =
      item.photoVariants?.[0]?.card ||
      item.photos?.[0] ||
      'https://placehold.co/600x400?text=No+Photo';

    return (
      <div
        key={item._id}
        onClick={() => onSelectItem && onSelectItem(item._id)}
        className="bg-white border border-neutral-200 rounded-2xl overflow-hidden hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col group"
      >
        <div className="relative aspect-[4/3] w-full bg-neutral-100 overflow-hidden">
          <img
            src={cardImg}
            alt={item.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            loading="lazy"
          />
          <div className="absolute top-2.5 left-2.5 flex gap-1">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/75 text-white backdrop-blur-md">
              {(item.condition || 'good').replace('_', ' ')}
            </span>
          </div>
          {item.ownerId?.ratingAvg > 0 && (
            <div className="absolute top-2.5 right-2.5 bg-white/95 backdrop-blur-md px-2 py-0.5 rounded-full text-[10px] font-bold text-black flex items-center gap-0.5 shadow-xs">
              <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
              <span>{Number(item.ownerId.ratingAvg).toFixed(1)}</span>
            </div>
          )}
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
          <div>
            <h3 className="font-bold text-neutral-900 text-sm line-clamp-1">{item.title}</h3>
            <p className="text-xs text-neutral-500 line-clamp-2 mt-1">{item.description}</p>
          </div>
          <div className="pt-2.5 border-t border-neutral-100 flex items-center justify-between">
            <div>
              <span className="text-sm font-extrabold text-black">
                {formatPaise(item.rentPerDayPaise)}
              </span>
              <span className="text-[11px] text-neutral-500"> / day</span>
            </div>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
              Demo money
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 pb-24 space-y-6">
      {/* Back navigation */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-600 hover:text-black transition"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Communities</span>
      </button>

      {/* A. Community Header with 3:1 Wide Banner */}
      <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-xs">
        <div className="relative aspect-[3/1] w-full bg-neutral-900 overflow-hidden">
          {community.coverImageUrl ? (
            <img
              src={community.coverImageUrl}
              alt={`${community.name} cover`}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-r from-neutral-900 via-neutral-800 to-black flex items-center justify-center px-6">
              <div className="text-center text-neutral-400">
                <Users className="w-8 h-8 mx-auto mb-1 opacity-50" />
                <span className="text-xs font-semibold tracking-wider uppercase">
                  {community.category || 'BorrowLoop Community'}
                </span>
              </div>
            </div>
          )}
          <div className="absolute top-3 right-3 flex items-center gap-2">
            {community.category && (
              <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/95 text-black shadow-xs">
                {community.category}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold shadow-xs ${
                community.type === 'private'
                  ? 'bg-amber-100 text-amber-900'
                  : 'bg-emerald-100 text-emerald-900'
              }`}
            >
              {community.type === 'private' ? (
                <>
                  <Lock className="w-3 h-3" /> Private
                </>
              ) : (
                <>
                  <Globe className="w-3 h-3" /> Public
                </>
              )}
            </span>
          </div>
        </div>

        <div className="p-6 sm:p-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-heading font-extrabold text-black tracking-tight">
                {community.name}
              </h1>
              <div className="flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                <span className="inline-flex items-center gap-1 font-medium text-neutral-700">
                  <MapPin className="w-3.5 h-3.5" />
                  {fullLocation || community.city}
                </span>
                <span>•</span>
                <span>
                  {community.membershipApproval === 'admin_approval'
                    ? 'Admin Approval Required'
                    : 'Open Membership'}
                </span>
              </div>
            </div>

            {/* Header Actions */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isOwner && (
                <button
                  type="button"
                  onClick={openEditModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-bold text-neutral-800 transition"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Community</span>
                </button>
              )}

              {!isMember && !isPending && (
                <>
                  {community.type === 'public' ? (
                    <button
                      type="button"
                      onClick={() => handleJoin()}
                      disabled={actionLoading}
                      className="px-5 py-2.5 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-50"
                    >
                      {actionLoading
                        ? 'Processing...'
                        : community.membershipApproval === 'admin_approval'
                          ? 'Request to Join'
                          : 'Join Community'}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleJoin()}
                        disabled={actionLoading}
                        className="px-4 py-2.5 bg-black hover:bg-neutral-800 text-white rounded-xl text-xs font-bold transition disabled:opacity-50"
                      >
                        Request to Join
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowInviteModal(true)}
                        className="inline-flex items-center gap-1 px-4 py-2.5 border border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-800 rounded-xl text-xs font-bold transition"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Use Invite Code</span>
                      </button>
                    </>
                  )}
                </>
              )}

              {isPending && (
                <div className="flex items-center gap-2">
                  <span className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs font-bold">
                    Request Pending Approval
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelRequest}
                    disabled={actionLoading}
                    className="px-3 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 rounded-xl text-xs font-semibold transition"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {isMember && !isOwner && (
                <button
                  type="button"
                  onClick={handleLeave}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-neutral-200 hover:bg-neutral-50 text-neutral-700 rounded-xl text-xs font-bold transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Leave</span>
                </button>
              )}
            </div>
          </div>

          {!isPrivateRestricted && community.description && (
            <p className="text-sm text-neutral-600 leading-relaxed pt-2 border-t border-neutral-100">
              {community.description}
            </p>
          )}

          {isPrivateRestricted && (
            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs text-neutral-600 flex items-center gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                This is a private community. Join with an invite code or request membership approval
                to view descriptions, listed items, members, and community rules.
              </span>
            </div>
          )}
        </div>
      </div>

      {/* B. Database-Driven Community Statistics */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center gap-2 text-neutral-500 text-xs font-semibold">
            <Users className="w-4 h-4" />
            <span>Total Members</span>
          </div>
          <div className="text-2xl font-heading font-extrabold text-black mt-1">
            {community.stats?.totalMembers ?? community.memberCount ?? 0}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center gap-2 text-neutral-500 text-xs font-semibold">
            <Package className="w-4 h-4" />
            <span>Total Listed Items</span>
          </div>
          <div className="text-2xl font-heading font-extrabold text-black mt-1">
            {community.stats?.totalItems ?? 0}
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-2xl p-4 sm:p-5 shadow-xs">
          <div className="flex items-center gap-2 text-neutral-500 text-xs font-semibold">
            <Award className="w-4 h-4" />
            <span>Successful Borrowings</span>
          </div>
          <div className="text-2xl font-heading font-extrabold text-black mt-1">
            {community.stats?.successfulBorrowings ?? 0}
          </div>
        </div>
      </div>

      {/* C. Navigation Tabs */}
      <div className="border-b border-neutral-200 flex gap-2 overflow-x-auto scrollbar-none">
        {TABS.map((t) => {
          const badge = t.id === 'members' && isOwner && requests.length > 0 ? requests.length : 0;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2.5 text-xs font-bold whitespace-nowrap border-b-2 transition flex items-center gap-1.5 ${
                activeTab === t.id
                  ? 'border-black text-black'
                  : 'border-transparent text-neutral-500 hover:text-black'
              }`}
            >
              <span>{t.label}</span>
              {badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-400 text-black">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Community Info */}
            <div className="lg:col-span-2 bg-white border border-neutral-200 rounded-2xl p-6 space-y-4 shadow-xs">
              <h2 className="text-base font-heading font-bold text-black">About this community</h2>
              <p className="text-sm text-neutral-600 leading-relaxed">
                {isPrivateRestricted
                  ? 'Community description is visible to active members only.'
                  : community.description || 'No description provided yet.'}
              </p>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-neutral-100 text-xs">
                <div>
                  <span className="text-neutral-400 font-semibold">Category</span>
                  <p className="font-bold text-black mt-0.5">{community.category}</p>
                </div>
                <div>
                  <span className="text-neutral-400 font-semibold">Location</span>
                  <p className="font-bold text-black mt-0.5">{fullLocation || community.city}</p>
                </div>
                <div>
                  <span className="text-neutral-400 font-semibold">Privacy & Approval</span>
                  <p className="font-bold text-black mt-0.5">
                    {community.type === 'public' ? 'Public' : 'Private'} •{' '}
                    {community.membershipApproval === 'admin_approval'
                      ? 'Admin Approval'
                      : 'Open Join'}
                  </p>
                </div>
                <div>
                  <span className="text-neutral-400 font-semibold">Member Limit</span>
                  <p className="font-bold text-black mt-0.5">
                    {community.maxMembers ? `${community.maxMembers} max` : 'Unlimited'}
                  </p>
                </div>
              </div>
            </div>

            {/* Area Map */}
            <div className="bg-white border border-neutral-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
              <div className="mb-2">
                <h3 className="text-xs font-bold text-black uppercase tracking-wider">
                  Neighborhood Area
                </h3>
                <p className="text-[11px] text-neutral-400">
                  Approximate locality (exact addresses are always private)
                </p>
              </div>
              {community.location?.coordinates ? (
                <MapArea
                  lat={community.location.coordinates[1]}
                  lng={community.location.coordinates[0]}
                  label={community.city}
                />
              ) : (
                <div className="h-44 rounded-xl bg-neutral-100 flex items-center justify-center text-xs text-neutral-400">
                  Location visible to members
                </div>
              )}
            </div>
          </div>

          {/* Recently Listed Items */}
          {!isPrivateRestricted && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-heading font-bold text-black">
                  Recently Listed Items
                </h2>
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('items')}
                    className="text-xs font-bold text-neutral-600 hover:text-black underline"
                  >
                    View all ({items.length})
                  </button>
                )}
              </div>
              {items.length === 0 ? (
                <div className="bg-white border border-dashed border-neutral-200 rounded-2xl p-8 text-center">
                  <Package className="w-7 h-7 text-neutral-300 mx-auto mb-2" />
                  <p className="text-xs text-neutral-500">
                    No items have been listed in this community yet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {items.slice(0, 4).map(renderItemCard)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'items' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-heading font-bold text-black">
              Community Items ({items.length})
            </h2>
            {isMember && onCreateItem && (
              <button
                type="button"
                onClick={onCreateItem}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-white rounded-xl text-xs font-bold hover:bg-neutral-800 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>List an Item</span>
              </button>
            )}
          </div>

          {isPrivateRestricted ? (
            <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center text-xs text-neutral-500">
              Join this private community to browse and borrow items listed by members.
            </div>
          ) : items.length === 0 ? (
            <div className="bg-white border border-dashed border-neutral-200 rounded-2xl p-10 text-center space-y-2">
              <Package className="w-8 h-8 text-neutral-300 mx-auto" />
              <p className="text-sm font-bold text-neutral-800">No items listed yet</p>
              <p className="text-xs text-neutral-500">
                Be the first member to share an item in {community.name}!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {items.map(renderItemCard)}
            </div>
          )}
        </div>
      )}

      {activeTab === 'members' && (
        <div className="space-y-6">
          {!isMember && !isOwner ? (
            <div className="bg-white border border-neutral-200 rounded-2xl p-8 text-center text-xs text-neutral-500">
              Only active community members can view the member directory.
            </div>
          ) : (
            <>
              {/* Owner Admin Panel */}
              {isOwner && (
                <div className="bg-white border border-neutral-200 rounded-2xl p-5 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-black" />
                      <h3 className="text-sm font-bold text-black">Administrator Tools</h3>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setShowTransferModal(true)}
                        className="px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 transition"
                      >
                        Transfer Ownership
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteCommunity}
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition"
                      >
                        Delete Community
                      </button>
                    </div>
                  </div>

                  {community.type === 'private' && community.inviteCode && (
                    <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-neutral-500 font-semibold">
                          Private Invite Code
                        </span>
                        <p className="font-mono text-sm font-bold text-black tracking-wider">
                          {community.inviteCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRegenerateCode}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate</span>
                      </button>
                    </div>
                  )}

                  {requests.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-neutral-100">
                      <h4 className="text-xs font-bold text-neutral-800">
                        Pending Join Requests ({requests.length})
                      </h4>
                      {requests.map((r) => (
                        <div
                          key={r.user?._id}
                          className="p-3 rounded-xl border border-neutral-200 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5">
                            <img
                              src={
                                r.user?.photoUrl ||
                                `https://ui-avatars.com/api/?name=${encodeURIComponent(r.user?.name || 'U')}`
                              }
                              alt={r.user?.name}
                              className="w-8 h-8 rounded-full object-cover"
                            />
                            <div>
                              <p className="text-xs font-bold text-black">{r.user?.name}</p>
                              <p className="text-[11px] text-neutral-500">
                                Trust Score: {r.user?.trustScore ?? 50}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApprove(r.user._id)}
                              className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                              aria-label="Approve"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(r.user._id)}
                              className="p-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700"
                              aria-label="Reject"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Active Members Directory */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {members.map((m) => (
                  <div
                    key={m.userId}
                    className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={
                          m.photoUrl ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(m.name || 'Member')}`
                        }
                        alt={m.name}
                        className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-black truncate">{m.name}</span>
                          {m.role === 'owner' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-black text-white shrink-0">
                              Administrator
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500">
                          Trust Score: {m.trustScore ?? 50}
                        </p>
                      </div>
                    </div>

                    {isOwner && m.role !== 'owner' && m.userId !== user?._id && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.userId)}
                        className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 transition"
                        aria-label="Remove member"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'rules' && (
        <div className="bg-white border border-neutral-200 rounded-2xl p-6 space-y-3 shadow-xs">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-black" />
            <h2 className="text-base font-heading font-bold text-black">Community Rules</h2>
          </div>
          {isPrivateRestricted ? (
            <p className="text-xs text-neutral-500">
              Community rules are visible to active members only.
            </p>
          ) : community.rules ? (
            <p className="text-sm text-neutral-700 whitespace-pre-line leading-relaxed">
              {community.rules}
            </p>
          ) : (
            <p className="text-xs text-neutral-500">
              No custom rules have been added by the community administrator yet. Standard
              BorrowLoop community safety and QR handover guidelines apply.
            </p>
          )}
        </div>
      )}

      {/* Invite Code Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-black">Enter Invite Code</h3>
            <input
              type="text"
              value={inputInviteCode}
              onChange={(e) => setInputInviteCode(e.target.value)}
              placeholder="e.g. ABCD1234"
              className="w-full px-3.5 py-2.5 border border-neutral-200 rounded-xl text-sm uppercase font-mono outline-none focus:border-black"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="flex-1 py-2.5 bg-neutral-100 text-neutral-800 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleJoin(inputInviteCode)}
                disabled={!inputInviteCode.trim() || actionLoading}
                className="flex-1 py-2.5 bg-black text-white rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {actionLoading ? 'Joining...' : 'Join'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-base font-bold text-black">Transfer Ownership</h3>
            <select
              value={newOwnerId}
              onChange={(e) => setNewOwnerId(e.target.value)}
              className="w-full text-xs px-3 py-2.5 border border-neutral-200 rounded-xl outline-none focus:border-black"
            >
              <option value="">Select a member...</option>
              {members
                .filter((m) => m.userId !== user?._id)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} (Trust: {m.trustScore})
                  </option>
                ))}
            </select>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="flex-1 py-2.5 bg-neutral-100 text-neutral-800 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransfer}
                disabled={!newOwnerId}
                className="flex-1 py-2.5 bg-black text-white rounded-xl text-xs font-bold disabled:opacity-50"
              >
                Confirm Transfer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Community Modal (Owner Only) */}
      {showEditModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-heading font-bold text-black">Edit Community</h3>
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
                {editError}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-neutral-800 mb-1">Community Name</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-800 mb-1">Category</label>
                  <select
                    value={editForm.category}
                    onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black"
                  >
                    {BUSINESS_CONFIG.COMMUNITY_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-800 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-neutral-800 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-neutral-800 mb-1">Privacy</label>
                  <select
                    value={editForm.type}
                    onChange={(e) => setEditForm({ ...editForm, type: e.target.value })}
                    className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black"
                  >
                    <option value="public">Public</option>
                    <option value="private">Private</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-neutral-800 mb-1">Approval Mode</label>
                  <select
                    value={editForm.membershipApproval}
                    onChange={(e) =>
                      setEditForm({ ...editForm, membershipApproval: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black"
                  >
                    <option value="auto">Anyone Can Join</option>
                    <option value="admin_approval">Admin Approval</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-neutral-800 mb-1">Community Rules</label>
                <textarea
                  rows={3}
                  value={editForm.rules}
                  onChange={(e) => setEditForm({ ...editForm, rules: e.target.value })}
                  className="w-full px-3 py-2 border border-neutral-200 rounded-xl outline-none focus:border-black resize-none"
                />
              </div>
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="flex-1 py-2.5 bg-neutral-100 text-neutral-800 rounded-xl text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSaving}
                className="flex-1 py-2.5 bg-black text-white rounded-xl text-xs font-bold disabled:opacity-50"
              >
                {editSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default CommunityDetailScreen;
