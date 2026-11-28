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
  ChevronDown,
} from 'lucide-react';
import { apiRequest } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { MapArea } from '../components/MapArea.jsx';
import { DetailPageSkeleton } from '../components/Skeleton.jsx';

export function CommunityDetailScreen({ communityId, onBack }) {
  const { user } = useAuth();
  const [community, setCommunity] = useState(null);
  const [members, setMembers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [activeTab, setActiveTab] = useState('members'); // members, requests
  const [membersOpen, setMembersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Invite code input dialog
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inputInviteCode, setInputInviteCode] = useState('');

  // Transfer ownership dialog
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [newOwnerId, setNewOwnerId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/communities/${communityId}`);
      setCommunity(data.community);

      if (data.community.membershipStatus === 'active') {
        const memRes = await apiRequest(`/communities/${communityId}/members`).catch(() => ({}));
        setMembers(memRes.members || []);

        if (data.community.userRole === 'owner') {
          const reqRes = await apiRequest(`/communities/${communityId}/requests`).catch(() => ({}));
          setRequests(reqRes.requests || []);
        }
      }
    } catch (err) {
      setError(err.message || 'Failed to load community details');
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
      setRequests(requests.filter((r) => r.user._id !== userId));
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to approve request');
    }
  };

  const handleReject = async (userId) => {
    try {
      await apiRequest(`/communities/${communityId}/requests/${userId}/reject`, { method: 'POST' });
      setRequests(requests.filter((r) => r.user._id !== userId));
    } catch (err) {
      alert(err.message || 'Failed to reject request');
    }
  };

  const handleRemoveMember = async (userId) => {
    if (!confirm('Remove this member from the community? They will be blocked from re-joining.'))
      return;
    try {
      await apiRequest(`/communities/${communityId}/members/${userId}`, { method: 'DELETE' });
      setMembers(members.filter((m) => m.userId !== userId));
      await loadData();
    } catch (err) {
      alert(err.message || 'Failed to remove member');
    }
  };

  const handleRegenerateCode = async () => {
    try {
      const data = await apiRequest(`/communities/${communityId}/invite-code`, { method: 'POST' });
      setCommunity({ ...community, inviteCode: data.inviteCode });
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
    if (!confirm('Are you sure you want to delete this community? This cannot be undone.')) return;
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
      <div className="p-4 space-y-3">
        <button
          onClick={onBack}
          className="text-xs text-primary flex items-center gap-1 font-medium"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back
        </button>
        <div className="p-3 bg-red-50 text-red-700 text-xs rounded-brand border border-red-200">
          {error || 'Community not found'}
        </div>
      </div>
    );
  }

  const isMember = community.membershipStatus === 'active';
  const isOwner = community.userRole === 'owner';
  const isPending = community.membershipStatus === 'pending';

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Schema.org Place JSON-LD for local community discovery */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Place',
            name: community.name,
            description: community.description,
            address: {
              '@type': 'PostalAddress',
              addressLocality: community.locationName,
            },
          }),
        }}
      />

      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="text-xs text-neutral-600 hover:text-black flex items-center gap-1.5 font-bold transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to communities</span>
        </button>

        {isOwner && (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-neutral-100 text-black border border-neutral-200">
            Community Owner
          </span>
        )}
      </div>

      {/* Main Info Card */}
      <div className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-heading font-black text-black leading-tight">
              {community.name}
            </h1>
            <p className="text-sm text-neutral-500 mt-1">{community.city}</p>
          </div>

          <span
            className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shrink-0 ${
              community.type === 'public'
                ? 'bg-neutral-100 text-neutral-900'
                : 'bg-black text-white'
            }`}
          >
            {community.type === 'public' ? (
              <Globe className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            <span className="capitalize">{community.type}</span>
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs text-neutral-500 pt-1">
          <div className="flex items-center gap-1.5 font-semibold text-black">
            <Users className="w-4 h-4 text-neutral-400" />
            <span>{community.memberCount} active members</span>
          </div>
        </div>

        {/* Map area (if coordinates available) */}
        {community.location?.coordinates && (
          <div className="pt-2">
            <MapArea
              center={community.location.coordinates}
              className="h-44 rounded-2xl overflow-hidden border border-neutral-200"
            />
          </div>
        )}

        {/* Description or Private Lock notice */}
        {isMember || community.type === 'public' ? (
          <p className="text-sm text-neutral-700 leading-relaxed pt-3 border-t border-neutral-100">
            {community.description || 'No description provided.'}
          </p>
        ) : (
          <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs text-neutral-600 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-neutral-400 shrink-0" />
            <span>
              This is a private community. Description and member lists are visible to verified
              members only.
            </span>
          </div>
        )}

        {/* Owner's Invite Code Section */}
        {isOwner && community.inviteCode && (
          <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-black flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> Community Invite Code:
              </span>
              <button
                type="button"
                onClick={handleRegenerateCode}
                className="text-xs text-neutral-600 hover:text-black font-semibold flex items-center gap-1 transition"
              >
                <RefreshCw className="w-3 h-3" /> Regenerate
              </button>
            </div>
            <div className="font-mono font-black text-base tracking-widest text-black">
              {community.inviteCode}
            </div>
            <p className="text-[11px] text-neutral-500">
              Share this invite code with neighbors or team members to let them join instantly
              without admin approval.
            </p>
          </div>
        )}

        {/* Join/Leave Action Bar */}
        <div className="pt-3">
          {!user ? (
            <div className="p-4 bg-neutral-50 text-center text-xs font-semibold text-neutral-600 rounded-2xl">
              Please log in to join this community.
            </div>
          ) : isMember ? (
            !isOwner && (
              <button
                type="button"
                onClick={handleLeave}
                disabled={actionLoading}
                className="w-full py-3 bg-neutral-100 hover:bg-neutral-200 text-neutral-900 text-xs font-bold rounded-full flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Leave Community</span>
              </button>
            )
          ) : isPending ? (
            <div className="flex items-center justify-between p-4 bg-neutral-100 border border-neutral-200 rounded-2xl text-xs text-black font-medium">
              <span>Join request pending owner approval</span>
              <button
                type="button"
                onClick={handleCancelRequest}
                className="text-xs font-bold text-black hover:underline"
              >
                Cancel request
              </button>
            </div>
          ) : community.type === 'public' ? (
            <button
              type="button"
              onClick={() => handleJoin()}
              disabled={actionLoading}
              className="w-full py-3.5 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white text-sm font-bold rounded-full shadow-xs transition"
            >
              {actionLoading ? 'Joining...' : 'Join Community (Instant)'}
            </button>
          ) : (
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => handleJoin()}
                disabled={actionLoading}
                className="flex-1 py-3.5 bg-neutral-100 hover:bg-neutral-200 text-black text-sm font-bold rounded-full transition"
              >
                Request to join
              </button>
              <button
                type="button"
                onClick={() => setShowInviteModal(true)}
                className="flex-1 py-3.5 bg-black hover:bg-neutral-800 text-white text-sm font-bold rounded-full transition shadow-xs"
              >
                Enter invite code
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Tabs for Active Members & Owners */}
      {isMember && (
        <div className="bg-white rounded-3xl border border-neutral-200 p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3">
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => {
                  if (activeTab !== 'members') {
                    setActiveTab('members');
                    setMembersOpen(true);
                  } else {
                    setMembersOpen((prev) => !prev);
                  }
                }}
                aria-expanded={activeTab === 'members' && membersOpen}
                className={`text-sm font-bold transition flex items-center gap-1.5 ${
                  activeTab === 'members' ? 'text-black' : 'text-neutral-500 hover:text-black'
                }`}
              >
                <span>Members ({members.length})</span>
                <ChevronDown
                  className={`w-4 h-4 text-neutral-500 transition-transform duration-200 ${
                    activeTab === 'members' && membersOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOwner && (
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className={`text-sm font-bold transition flex items-center gap-2 ${
                    activeTab === 'requests' ? 'text-black' : 'text-neutral-500 hover:text-black'
                  }`}
                >
                  <span>Requests</span>
                  {requests.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full text-xs bg-black text-white">
                      {requests.length}
                    </span>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Members List (Collapsible Dropdown) */}
          {activeTab === 'members' && (
            <div className={`accordion-content ${membersOpen ? 'is-open' : ''}`}>
              <div className="accordion-inner">
                <div className="divide-y divide-slate-100">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="py-2.5 flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-full bg-slate-100 overflow-hidden flex items-center justify-center font-bold text-[10px] text-slate-500">
                          {m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            m.name.charAt(0)
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{m.name}</span>
                            {m.role === 'owner' && (
                              <span className="text-[10px] px-1 py-0.2 rounded bg-black text-white font-bold">
                                Owner
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-text-muted flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-black" />
                            <span>Trust: {m.trustScore}</span>
                          </div>
                        </div>
                      </div>

                      {isOwner && m.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(m.userId)}
                          className="text-[11px] text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Requests Tab (Owner Only) */}
          {activeTab === 'requests' && isOwner && (
            <div className="divide-y divide-slate-100">
              {requests.length === 0 ? (
                <p className="text-xs text-text-muted py-3 text-center">No pending join requests</p>
              ) : (
                requests.map((r) => (
                  <div
                    key={r.membershipId}
                    className="py-2.5 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{r.user?.name}</div>
                      <div className="text-[10px] text-text-muted">
                        Trust Score: {r.user?.trustScore} • Requested:{' '}
                        {new Date(r.requestedAt).toLocaleDateString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApprove(r.user._id)}
                        className="p-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-brand"
                        title="Approve"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(r.user._id)}
                        className="p-1.5 bg-red-100 hover:bg-red-200 text-red-800 rounded-brand"
                        title="Reject"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* Owner Administration Controls */}
      {isOwner && (
        <div className="bg-surface rounded-brand border border-slate-200 p-4 shadow-sm space-y-2">
          <h3 className="text-xs font-bold text-slate-900">Owner Controls</h3>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowTransferModal(true)}
              className="flex-1 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-brand"
            >
              Transfer Ownership
            </button>
            <button
              type="button"
              onClick={handleDeleteCommunity}
              className="py-2 px-3 text-red-600 hover:bg-red-50 text-xs font-semibold rounded-brand flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Enter Invite Code Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-brand max-w-sm w-full p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-primary" /> Enter Invite Code
            </h3>
            <p className="text-xs text-text-muted">
              Enter the 10-character code provided by the community owner to join instantly.
            </p>
            <input
              type="text"
              placeholder="e.g. A1B2C3D4E5"
              value={inputInviteCode}
              onChange={(e) => setInputInviteCode(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-brand outline-none focus:border-primary font-mono tracking-wider"
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-700 rounded-brand text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleJoin(inputInviteCode)}
                disabled={actionLoading || !inputInviteCode.trim()}
                className="flex-1 py-2 bg-primary text-white rounded-brand text-xs font-semibold disabled:opacity-50"
              >
                {actionLoading ? 'Joining...' : 'Submit Code'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Ownership Modal */}
      {showTransferModal && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-brand max-w-sm w-full p-5 space-y-3 shadow-xl">
            <h3 className="text-sm font-bold text-slate-900">Transfer Community Ownership</h3>
            <p className="text-xs text-text-muted">
              Select an active member to receive ownership of this community. You will become a
              regular member.
            </p>
            <select
              value={newOwnerId}
              onChange={(e) => setNewOwnerId(e.target.value)}
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-brand outline-none focus:border-primary"
            >
              <option value="">Select a member...</option>
              {members
                .filter((m) => m.userId !== user._id)
                .map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} (Trust: {m.trustScore})
                  </option>
                ))}
            </select>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowTransferModal(false)}
                className="flex-1 py-2 bg-slate-100 text-slate-700 rounded-brand text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTransfer}
                disabled={!newOwnerId}
                className="flex-1 py-2 bg-primary text-white rounded-brand text-xs font-semibold disabled:opacity-50"
              >
                Confirm Transfer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default CommunityDetailScreen;
