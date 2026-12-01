import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  ArrowLeft,
  LayoutDashboard,
  Settings,
  Shield,
  Users,
  UserPlus,
  Search,
  Check,
  X,
  Globe,
  Lock,
  AlertCircle,
  CheckCircle2,
  User as UserIcon,
  ShieldAlert,
  Crown,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { DetailPageSkeleton } from '../components/Skeleton.jsx';
import { CoverImageField } from '../components/CoverImageField.jsx';
import { CommunityLocationPicker } from '../components/CommunityLocationPicker.jsx';

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'general', label: 'General Settings', icon: Settings },
  { id: 'privacy', label: 'Privacy & Membership', icon: Shield },
  { id: 'members', label: 'Member Management', icon: Users },
  { id: 'requests', label: 'Join Requests', icon: UserPlus },
];

function formatDate(dateVal) {
  if (!dateVal) return '—';
  return new Date(dateVal).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function CommunityManageScreen({ communityId, onBack, onDeleted }) {
  const [activeSection, setActiveSection] = useState('overview');
  const [community, setCommunity] = useState(null);
  const [members, setMembers] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  // Form states
  const [generalForm, setGeneralForm] = useState({
    name: '',
    description: '',
    coverImageUrl: '',
    pinCode: '',
    city: '',
    locality: '',
    state: '',
    country: '',
    formattedAddress: '',
    placeId: '',
    coordinates: [77.59, 12.97],
  });
  const [privacyForm, setPrivacyForm] = useState({
    type: 'public',
    membershipApproval: 'auto',
    maxMembers: '',
    rules: '',
  });

  const [uploadingCover, setUploadingCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  // Member & Request UI states
  const [memberSearch, setMemberSearch] = useState('');
  const [memberActionBusyId, setMemberActionBusyId] = useState(null);
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState(null);
  const [profileModalUser, setProfileModalUser] = useState(null);
  const [requestActionBusyId, setRequestActionBusyId] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deletingCommunity, setDeletingCommunity] = useState(false);
  const [deleteError, setDeleteError] = useState(null);

  const hydrateForms = useCallback((comm) => {
    setGeneralForm({
      name: comm.name || '',
      description: comm.description || '',
      coverImageUrl: comm.coverImageUrl || '',
      pinCode: comm.pinCode || '',
      city: comm.city || '',
      locality: comm.locality || '',
      state: comm.state || '',
      country: comm.country || '',
      formattedAddress: comm.formattedAddress || '',
      placeId: comm.placeId || '',
      coordinates: comm.location?.coordinates || [77.59, 12.97],
    });
    setPrivacyForm({
      type: comm.type || 'public',
      membershipApproval: comm.membershipApproval || 'auto',
      maxMembers: comm.maxMembers ? String(comm.maxMembers) : '',
      rules: comm.rules || '',
    });
  }, []);

  const loadDashboardData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const commRes = await apiRequest(`/communities/${communityId}`);
      const commData = commRes.community || commRes;
      setCommunity(commData);
      hydrateForms(commData);

      const canManage =
        commData.isOwner ||
        commData.isAdmin ||
        commData.userRole === 'owner' ||
        commData.userRole === 'moderator';

      if (canManage) {
        const [membersData, reqData] = await Promise.all([
          apiRequest(`/communities/${communityId}/members`).catch(() => ({ members: [] })),
          apiRequest(`/communities/${communityId}/requests`).catch(() => ({ requests: [] })),
        ]);
        setMembers(membersData.members || []);
        setRequests(reqData.requests || []);
      }
    } catch (err) {
      setLoadError(toFriendlyErrorMessage(err, 'Could not load community management dashboard.'));
    } finally {
      setLoading(false);
    }
  }, [communityId, hydrateForms]);

  useEffect(() => {
    if (communityId) loadDashboardData();
  }, [communityId, loadDashboardData]);

  const hasGeneralUnsaved = useMemo(() => {
    if (!community) return false;
    return (
      generalForm.name !== (community.name || '') ||
      generalForm.description !== (community.description || '') ||
      generalForm.coverImageUrl !== (community.coverImageUrl || '') ||
      generalForm.pinCode !== (community.pinCode || '') ||
      generalForm.city !== (community.city || '') ||
      generalForm.locality !== (community.locality || '') ||
      generalForm.state !== (community.state || '') ||
      generalForm.country !== (community.country || '') ||
      generalForm.formattedAddress !== (community.formattedAddress || '') ||
      generalForm.placeId !== (community.placeId || '') ||
      generalForm.coordinates?.[0] !== (community.location?.coordinates?.[0] ?? 77.59) ||
      generalForm.coordinates?.[1] !== (community.location?.coordinates?.[1] ?? 12.97)
    );
  }, [community, generalForm]);

  const hasPrivacyUnsaved = useMemo(() => {
    if (!community) return false;
    const origMax = community.maxMembers ? String(community.maxMembers) : '';
    return (
      privacyForm.type !== (community.type || 'public') ||
      privacyForm.membershipApproval !== (community.membershipApproval || 'auto') ||
      privacyForm.maxMembers !== origMax ||
      privacyForm.rules !== (community.rules || '')
    );
  }, [community, privacyForm]);

  const hasUnsavedChanges = hasGeneralUnsaved || hasPrivacyUnsaved;

  useEffect(() => {
    if (!hasUnsavedChanges) return undefined;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const switchSection = (nextId) => {
    if (nextId === activeSection) return;
    if (
      (activeSection === 'general' && hasGeneralUnsaved) ||
      (activeSection === 'privacy' && hasPrivacyUnsaved)
    ) {
      if (!window.confirm('You have unsaved changes. Discard them and switch sections?')) {
        return;
      }
      if (community) hydrateForms(community);
    }
    setFormError(null);
    setSuccessMsg(null);
    setActiveSection(nextId);
  };

  const handleBackClick = () => {
    if (hasUnsavedChanges) {
      if (!window.confirm('You have unsaved changes. Leave without saving?')) {
        return;
      }
    }
    onBack();
  };

  const handleSaveGeneral = async (e) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    if (generalForm.name.trim().length < 2) {
      setFormError('Community name must be at least 2 characters.');
      return;
    }
    if (!generalForm.description.trim()) {
      setFormError('Community description is required.');
      return;
    }
    if (!/^\d{6}$/.test((generalForm.pinCode || '').trim())) {
      setFormError('Please enter a valid 6-digit PIN code.');
      return;
    }
    if (generalForm.city.trim().length < 2) {
      setFormError('City is required.');
      return;
    }
    if (
      !Array.isArray(generalForm.coordinates) ||
      generalForm.coordinates.length !== 2 ||
      !Number.isFinite(Number(generalForm.coordinates[0])) ||
      !Number.isFinite(Number(generalForm.coordinates[1]))
    ) {
      setFormError('Please select a valid location on the map before saving.');
      return;
    }

    setSaving(true);
    try {
      const updatedRes = await apiRequest(`/communities/${communityId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: generalForm.name.trim(),
          description: generalForm.description.trim(),
          coverImageUrl: generalForm.coverImageUrl,
          pinCode: (generalForm.pinCode || '').trim(),
          city: generalForm.city.trim(),
          locality: generalForm.locality.trim(),
          state: generalForm.state.trim(),
          country: generalForm.country.trim(),
          formattedAddress: generalForm.formattedAddress.trim(),
          placeId: generalForm.placeId.trim(),
          location: {
            type: 'Point',
            coordinates: generalForm.coordinates,
          },
        }),
      });
      const updated = updatedRes.community || updatedRes;
      setCommunity(updated);
      hydrateForms(updated);
      setSuccessMsg('General settings saved successfully.');
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, 'Could not save general settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacy = async (e) => {
    e.preventDefault();
    setFormError(null);
    setSuccessMsg(null);

    let parsedMax = null;
    if (privacyForm.maxMembers.trim() !== '') {
      const n = Number(privacyForm.maxMembers);
      if (!Number.isInteger(n) || n < 2 || n > 100000) {
        setFormError('Maximum member limit must be a whole number between 2 and 100,000.');
        return;
      }
      parsedMax = n;
    }

    setSaving(true);
    try {
      const updatedRes = await apiRequest(`/communities/${communityId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          type: privacyForm.type,
          membershipApproval: privacyForm.membershipApproval,
          maxMembers: parsedMax,
          rules: privacyForm.rules,
        }),
      });
      const updated = updatedRes.community || updatedRes;
      setCommunity(updated);
      hydrateForms(updated);
      setSuccessMsg('Privacy & membership settings updated.');
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, 'Could not update privacy & membership settings.'));
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!confirmRemoveTarget) return;
    const targetId = confirmRemoveTarget.userId;
    setMemberActionBusyId(targetId);
    setFormError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/communities/${communityId}/members/${targetId}`, { method: 'DELETE' });
      setMembers((prev) => prev.filter((m) => m.userId !== targetId));
      setCommunity((prev) =>
        prev ? { ...prev, memberCount: Math.max(0, (prev.memberCount || 1) - 1) } : prev,
      );
      setSuccessMsg(`${confirmRemoveTarget.name} was removed from the community.`);
      setConfirmRemoveTarget(null);
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, 'Could not remove member.'));
      setConfirmRemoveTarget(null);
    } finally {
      setMemberActionBusyId(null);
    }
  };

  const handleToggleAdminRole = async (member) => {
    const nextRole = member.role === 'moderator' ? 'member' : 'moderator';
    setMemberActionBusyId(member.userId);
    setFormError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/communities/${communityId}/members/${member.userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      setMembers((prev) =>
        prev.map((m) => (m.userId === member.userId ? { ...m, role: nextRole } : m)),
      );
      setSuccessMsg(
        nextRole === 'moderator'
          ? `${member.name} promoted to Administrator.`
          : `${member.name} changed back to Member.`,
      );
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, 'Could not update member role.'));
    } finally {
      setMemberActionBusyId(null);
    }
  };

  const handleRequestAction = async (targetUserId, action) => {
    setRequestActionBusyId(targetUserId);
    setFormError(null);
    setSuccessMsg(null);
    try {
      await apiRequest(`/communities/${communityId}/requests/${targetUserId}/${action}`, {
        method: 'POST',
      });
      const [commRes, membersData, reqData] = await Promise.all([
        apiRequest(`/communities/${communityId}`),
        apiRequest(`/communities/${communityId}/members`).catch(() => ({ members: [] })),
        apiRequest(`/communities/${communityId}/requests`).catch(() => ({ requests: [] })),
      ]);
      setCommunity(commRes.community || commRes);
      setMembers(membersData.members || []);
      setRequests(reqData.requests || []);
      setSuccessMsg(
        action === 'approve' ? 'Membership request approved.' : 'Membership request rejected.',
      );
    } catch (err) {
      setFormError(toFriendlyErrorMessage(err, `Could not ${action} membership request.`));
      // Refresh request list in case it was already processed
      const reqData = await apiRequest(`/communities/${communityId}/requests`).catch(() => null);
      if (reqData?.requests) setRequests(reqData.requests);
    } finally {
      setRequestActionBusyId(null);
    }
  };

  const handleDeleteCommunity = async (e) => {
    e.preventDefault();
    if (!community || deletingCommunity) return;
    if (deleteConfirmName.trim() !== community.name.trim()) {
      setDeleteError('Please type the exact community name to confirm deletion.');
      return;
    }

    setDeletingCommunity(true);
    setDeleteError(null);
    try {
      await apiRequest(`/communities/${communityId}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirmName: deleteConfirmName.trim() }),
      });
      setShowDeleteModal(false);
      if (onDeleted) {
        onDeleted(`Community "${community.name}" was permanently deleted.`);
      } else if (onBack) {
        onBack();
      }
    } catch (err) {
      setDeleteError(
        toFriendlyErrorMessage(err, 'Could not delete community. Please resolve active bookings.'),
      );
    } finally {
      setDeletingCommunity(false);
    }
  };

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => (m.name || '').toLowerCase().includes(q));
  }, [members, memberSearch]);

  if (loading) {
    return <DetailPageSkeleton />;
  }

  const isCreator = Boolean(community?.isOwner || community?.userRole === 'owner');
  const isAdmin = Boolean(isCreator || community?.isAdmin || community?.userRole === 'moderator');
  const visibleSections = isCreator
    ? [...SECTIONS, { id: 'advanced', label: 'Advanced Settings', icon: AlertTriangle }]
    : SECTIONS;

  if (loadError || !community || !isAdmin) {
    return (
      <div className="max-w-xl mx-auto py-12 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 hover:text-black"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to community</span>
        </button>
        <div className="p-6 bg-white border border-neutral-200 rounded-2xl text-center space-y-2">
          <ShieldAlert className="w-8 h-8 text-black mx-auto" />
          <h1 className="text-base font-heading font-bold text-black">
            {loadError ? 'Unable to load dashboard' : 'Administrator access required'}
          </h1>
          <p className="text-xs text-neutral-500">
            {loadError ||
              'Only the community creator or authorized administrators can manage this community.'}
          </p>
        </div>
      </div>
    );
  }

  const locationSummary = [community.locality, community.city, community.state, community.country]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-24">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={handleBackClick}
            className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 hover:text-black transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {community.name}</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-heading font-black tracking-tight text-black">
            Manage Community
          </h1>
        </div>

        <span className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-neutral-100 border border-neutral-200 text-xs font-bold text-black">
          {isCreator ? <Crown className="w-3.5 h-3.5" /> : <Shield className="w-3.5 h-3.5" />}
          <span>{isCreator ? 'Creator' : 'Administrator'}</span>
        </span>
      </div>

      {/* Feedback Banners */}
      {formError && (
        <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="font-medium">{formError}</span>
        </div>
      )}
      {successMsg && (
        <div className="p-3.5 bg-neutral-900 text-white rounded-2xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="font-medium">{successMsg}</span>
        </div>
      )}

      {/* Mobile Horizontal Section Tabs */}
      <nav
        aria-label="Management sections"
        className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      >
        {visibleSections.map((sec) => {
          const Icon = sec.icon;
          const active = activeSection === sec.id;
          return (
            <button
              key={sec.id}
              type="button"
              onClick={() => switchSection(sec.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition shrink-0 ${
                active
                  ? 'bg-black text-white border-black'
                  : 'bg-white text-neutral-600 border-neutral-200 hover:border-black hover:text-black'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{sec.label}</span>
              {sec.id === 'requests' && requests.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] ${
                    active ? 'bg-white text-black' : 'bg-black text-white'
                  }`}
                >
                  {requests.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Desktop Two-Column Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 bg-white border border-neutral-200 rounded-2xl p-3 space-y-1 sticky top-24">
          {visibleSections.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => switchSection(sec.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition text-left ${
                  active
                    ? 'bg-black text-white'
                    : 'text-neutral-700 hover:bg-neutral-100 hover:text-black'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{sec.label}</span>
                </span>
                {sec.id === 'requests' && requests.length > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      active ? 'bg-white text-black' : 'bg-black text-white'
                    }`}
                  >
                    {requests.length}
                  </span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content Panel */}
        <main className="lg:col-span-9 bg-white border border-neutral-200 rounded-2xl p-6 sm:p-8 shadow-xs">
          {/* 1. OVERVIEW */}
          {activeSection === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-heading font-bold text-black">Community Overview</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Summary of your community profile and quick administrative actions.
                </p>
              </div>

              <div className="border border-neutral-200 rounded-2xl flex flex-col sm:flex-row">
                <div className="sharp-image-frame sm:w-56 h-40 sm:h-auto bg-neutral-100 rounded-none shrink-0 flex items-center justify-center overflow-hidden">
                  {community.coverImageUrl ? (
                    <img
                      src={community.coverImageUrl}
                      alt={community.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-semibold text-neutral-400">No cover image</span>
                  )}
                </div>
                <div className="p-5 flex-1 min-w-0 space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-heading font-bold text-black [overflow-wrap:anywhere]">
                      {community.name}
                    </h3>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-neutral-100 text-black border border-neutral-200 capitalize">
                      {community.type === 'public' ? (
                        <Globe className="w-3 h-3" />
                      ) : (
                        <Lock className="w-3 h-3" />
                      )}
                      {community.type}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 [overflow-wrap:anywhere]">
                    {locationSummary || community.city}
                  </p>
                  {community.description && (
                    <p className="text-xs text-neutral-600 leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">
                      {community.description}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Total Members
                  </span>
                  <div className="text-2xl font-heading font-black text-black mt-1">
                    {community.memberCount ?? members.length}
                    {community.maxMembers ? (
                      <span className="text-xs font-medium text-neutral-500">
                        {' '}
                        / {community.maxMembers} max
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-neutral-50 border border-neutral-200">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    Pending Join Requests
                  </span>
                  <div className="text-2xl font-heading font-black text-black mt-1">
                    {requests.length}
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-3">
                  Quick Navigation
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => switchSection('general')}
                    className="p-4 rounded-2xl border border-neutral-200 hover:border-black text-left transition space-y-1"
                  >
                    <Settings className="w-4 h-4 text-black" />
                    <div className="text-xs font-bold text-black">General Settings</div>
                    <div className="text-[11px] text-neutral-500">
                      Edit name, description, cover &amp; location
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSection('members')}
                    className="p-4 rounded-2xl border border-neutral-200 hover:border-black text-left transition space-y-1"
                  >
                    <Users className="w-4 h-4 text-black" />
                    <div className="text-xs font-bold text-black">Member Management</div>
                    <div className="text-[11px] text-neutral-500">
                      Search, view profiles, roles &amp; removals
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchSection('requests')}
                    className="p-4 rounded-2xl border border-neutral-200 hover:border-black text-left transition space-y-1"
                  >
                    <UserPlus className="w-4 h-4 text-black" />
                    <div className="text-xs font-bold text-black">
                      Join Requests ({requests.length})
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      Approve or reject incoming requests
                    </div>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 2. GENERAL SETTINGS (NO Community Category field) */}
          {activeSection === 'general' && (
            <form onSubmit={handleSaveGeneral} className="space-y-6">
              <div>
                <h2 className="text-lg font-heading font-bold text-black">General Settings</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Update your community&apos;s basic information, cover image, and location.
                </p>
              </div>

              {/* Cover Image Management */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-neutral-800">
                  Cover Image{' '}
                  <span className="text-neutral-400 font-normal">(Fixed 3:1 aspect ratio)</span>
                </label>
                <CoverImageField
                  value={generalForm.coverImageUrl}
                  onChange={(url) => setGeneralForm((prev) => ({ ...prev, coverImageUrl: url }))}
                  onUploadingChange={setUploadingCover}
                />
              </div>

              {/* Community Information */}
              <div className="space-y-4 pt-2 border-t border-neutral-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                  Community Information
                </h3>
                <div>
                  <label
                    htmlFor="comm-name"
                    className="block text-xs font-bold text-neutral-800 mb-1"
                  >
                    Community Name *
                  </label>
                  <input
                    id="comm-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={generalForm.name}
                    onChange={(e) => setGeneralForm({ ...generalForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="comm-desc"
                    className="block text-xs font-bold text-neutral-800 mb-1"
                  >
                    Community Description *
                  </label>
                  <textarea
                    id="comm-desc"
                    rows={4}
                    required
                    maxLength={500}
                    value={generalForm.description}
                    onChange={(e) =>
                      setGeneralForm({ ...generalForm, description: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition resize-y"
                  />
                </div>
              </div>

              {/* Location Information */}
              <div className="pt-2 border-t border-neutral-100">
                <CommunityLocationPicker
                  value={{
                    pinCode: generalForm.pinCode,
                    country: generalForm.country,
                    state: generalForm.state,
                    city: generalForm.city,
                    locality: generalForm.locality,
                    formattedAddress: generalForm.formattedAddress,
                    placeId: generalForm.placeId,
                    coordinates: generalForm.coordinates,
                  }}
                  onChange={(loc) =>
                    setGeneralForm((prev) => ({
                      ...prev,
                      pinCode: loc.pinCode,
                      country: loc.country,
                      state: loc.state,
                      city: loc.city,
                      locality: loc.locality,
                      formattedAddress: loc.formattedAddress,
                      placeId: loc.placeId,
                      coordinates: loc.coordinates,
                    }))
                  }
                  autoDetectOnMount={false}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    hydrateForms(community);
                    setFormError(null);
                  }}
                  className="px-5 py-2.5 rounded-full border border-neutral-300 hover:border-black text-xs font-bold text-black transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploadingCover}
                  className="px-6 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* 3. PRIVACY & MEMBERSHIP */}
          {activeSection === 'privacy' && (
            <form onSubmit={handleSavePrivacy} className="space-y-6">
              <div>
                <h2 className="text-lg font-heading font-bold text-black">
                  Privacy &amp; Membership
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Control who can discover and join your community. Existing members are preserved.
                </p>
              </div>

              {/* A. Community Privacy */}
              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-neutral-800">Community Privacy</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: 'public',
                      title: 'Public',
                      icon: Globe,
                      desc: 'Appears in community discovery. Anyone nearby can view public details.',
                    },
                    {
                      id: 'private',
                      title: 'Private',
                      icon: Lock,
                      desc: 'Restricted details and item listings are hidden from non-members.',
                    },
                  ].map((opt) => {
                    const Icon = opt.icon;
                    const active = privacyForm.type === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPrivacyForm({ ...privacyForm, type: opt.id })}
                        className={`p-4 rounded-2xl border text-left transition space-y-1.5 ${
                          active
                            ? 'border-black bg-neutral-50 ring-1 ring-black'
                            : 'border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-black">
                          <Icon className="w-4 h-4" />
                          <span>{opt.title}</span>
                        </div>
                        <p className="text-[11px] text-neutral-500 leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* B. Membership Approval */}
              <div className="space-y-2.5 pt-2 border-t border-neutral-100">
                <span className="block text-xs font-bold text-neutral-800">
                  Membership Approval
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      id: 'auto',
                      title: 'Anyone Can Join',
                      desc: 'Eligible users become active members immediately upon joining.',
                    },
                    {
                      id: 'admin_approval',
                      title: 'Admin Approval Required',
                      desc: 'Incoming users submit a request for administrator review.',
                    },
                  ].map((opt) => {
                    const active = privacyForm.membershipApproval === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPrivacyForm({ ...privacyForm, membershipApproval: opt.id })
                        }
                        className={`p-4 rounded-2xl border text-left transition space-y-1 ${
                          active
                            ? 'border-black bg-neutral-50 ring-1 ring-black'
                            : 'border-neutral-200 hover:border-neutral-400'
                        }`}
                      >
                        <div className="text-xs font-bold text-black">{opt.title}</div>
                        <p className="text-[11px] text-neutral-500 leading-relaxed">{opt.desc}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* C. Maximum Member Limit */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-100">
                <label htmlFor="max-members" className="block text-xs font-bold text-neutral-800">
                  Maximum Member Limit (optional)
                </label>
                <input
                  id="max-members"
                  type="number"
                  min="2"
                  max="100000"
                  placeholder="Unlimited"
                  value={privacyForm.maxMembers}
                  onChange={(e) => setPrivacyForm({ ...privacyForm, maxMembers: e.target.value })}
                  className="w-full sm:w-64 px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition"
                />
                <p className="text-[11px] text-neutral-500">
                  New memberships are blocked once this limit is reached. Reducing the limit will
                  not remove existing members.
                </p>
              </div>

              {/* D. Community Rules */}
              <div className="space-y-1.5 pt-2 border-t border-neutral-100">
                <label htmlFor="comm-rules" className="block text-xs font-bold text-neutral-800">
                  Community Rules
                </label>
                <textarea
                  id="comm-rules"
                  rows={5}
                  maxLength={2000}
                  placeholder="Share guidelines for respectful borrowing, handovers, and communication..."
                  value={privacyForm.rules}
                  onChange={(e) => setPrivacyForm({ ...privacyForm, rules: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-sm outline-none transition resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => {
                    hydrateForms(community);
                    setFormError(null);
                  }}
                  className="px-5 py-2.5 rounded-full border border-neutral-300 hover:border-black text-xs font-bold text-black transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* 4. MEMBER MANAGEMENT */}
          {activeSection === 'members' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-heading font-bold text-black">
                    Member Management ({members.length})
                  </h2>
                  <p className="text-xs text-neutral-500 mt-0.5">
                    Search members, inspect profiles, manage admin roles, or remove members.
                  </p>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Search members by name..."
                    aria-label="Search members"
                    className="w-full pl-9 pr-3 py-2 bg-neutral-50 focus:bg-white border border-neutral-200 focus:border-black rounded-xl text-xs outline-none transition"
                  />
                </div>
              </div>

              {filteredMembers.length === 0 ? (
                <div className="py-10 text-center text-xs text-neutral-500 border border-dashed border-neutral-200 rounded-2xl">
                  No members match your search.
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {filteredMembers.map((m) => {
                    const isMemberCreator = m.role === 'owner';
                    const isMemberAdmin = m.role === 'moderator';
                    const canRemoveThisMember = !isMemberCreator && (isCreator || !isMemberAdmin);
                    const isBusy = memberActionBusyId === m.userId;

                    return (
                      <div
                        key={m.userId}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={m.photoUrl || 'https://placehold.co/80x80?text=U'}
                            alt={m.name}
                            className="w-10 h-10 rounded-full object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-black truncate">
                                {m.name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  isMemberCreator
                                    ? 'bg-black text-white'
                                    : isMemberAdmin
                                      ? 'bg-neutral-200 text-black'
                                      : 'bg-neutral-100 text-neutral-600'
                                }`}
                              >
                                {isMemberCreator ? 'Creator' : isMemberAdmin ? 'Admin' : 'Member'}
                              </span>
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              Joined {formatDate(m.joinedAt)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setProfileModalUser({
                                name: m.name,
                                photoUrl: m.photoUrl,
                                trustScore: m.trustScore,
                                role: m.role,
                                dateLabel: `Joined ${formatDate(m.joinedAt)}`,
                              })
                            }
                            className="px-3 py-1.5 rounded-full border border-neutral-200 hover:border-black text-xs font-bold text-black transition"
                          >
                            View Profile
                          </button>

                          {isCreator && !isMemberCreator && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleToggleAdminRole(m)}
                              className="px-3 py-1.5 rounded-full border border-neutral-200 hover:border-black text-xs font-bold text-black transition disabled:opacity-50"
                            >
                              {isMemberAdmin ? 'Remove Admin' : 'Make Admin'}
                            </button>
                          )}

                          {canRemoveThisMember && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmRemoveTarget(m)}
                              className="px-3 py-1.5 rounded-full border border-red-200 hover:bg-red-50 text-xs font-bold text-red-700 transition disabled:opacity-50"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 5. JOIN REQUESTS */}
          {activeSection === 'requests' && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-heading font-bold text-black">
                  Join Requests ({requests.length})
                </h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Review and respond to incoming membership requests.
                </p>
              </div>

              {community.membershipApproval === 'auto' && (
                <div className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-600">
                  This community currently allows direct joining (<strong>Anyone Can Join</strong>).
                  Switch to <strong>Admin Approval Required</strong> in Privacy &amp; Membership to
                  require approval for new members.
                </div>
              )}

              {requests.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-neutral-200 rounded-2xl space-y-2">
                  <UserPlus className="w-7 h-7 text-neutral-300 mx-auto" />
                  <p className="text-sm font-bold text-black">No pending membership requests.</p>
                  <p className="text-xs text-neutral-500">
                    New requests will appear here for review.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-100">
                  {requests.map((r) => {
                    const reqUser = r.user || {};
                    const isBusy = requestActionBusyId === reqUser._id;
                    return (
                      <div
                        key={r.membershipId}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={reqUser.photoUrl || 'https://placehold.co/80x80?text=U'}
                            alt={reqUser.name}
                            className="w-10 h-10 rounded-full object-cover border border-neutral-200 bg-neutral-100 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-black truncate">
                              {reqUser.name}
                            </div>
                            <div className="text-[11px] text-neutral-500">
                              Requested {formatDate(r.requestedAt)}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setProfileModalUser({
                                name: reqUser.name,
                                photoUrl: reqUser.photoUrl,
                                trustScore: reqUser.trustScore,
                                role: 'Applicant',
                                dateLabel: `Requested ${formatDate(r.requestedAt)}`,
                              })
                            }
                            className="px-3 py-1.5 rounded-full border border-neutral-200 hover:border-black text-xs font-bold text-black transition"
                          >
                            View Profile
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRequestAction(reqUser._id, 'approve')}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold transition disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Accept</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRequestAction(reqUser._id, 'reject')}
                            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full border border-red-200 hover:bg-red-50 text-red-700 text-xs font-bold transition disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 6. ADVANCED SETTINGS (Original Creator Only) */}
          {activeSection === 'advanced' && isCreator && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-heading font-bold text-black">Advanced Settings</h2>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Creator-only controls for permanent community lifecycle actions.
                </p>
              </div>

              <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-600 space-y-1">
                <p className="font-bold text-black">Community Ownership</p>
                <p>
                  Only the original community creator can access Advanced Settings or permanently
                  delete this community.
                </p>
              </div>

              {/* Danger Zone */}
              <div className="rounded-2xl border border-red-200 bg-red-50/40 p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-heading font-bold text-red-900">Danger Zone</h3>
                    <p className="text-xs text-red-800/90 leading-relaxed">
                      Deleting this community permanently removes it from BorrowLoop discovery,
                      closes all memberships and pending join requests, and invalidates invite
                      codes. Historical bookings and payment records are preserved, and items shared
                      with other communities remain active there.
                    </p>
                    <p className="text-[11px] text-red-700 font-medium">
                      Deletion is blocked if any community item currently has active or pending
                      borrowing bookings.
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-red-200/70 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmName('');
                      setDeleteError(null);
                      setShowDeleteModal(true);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition shadow-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Community</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Member Removal Confirmation Dialog */}
      {confirmRemoveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-white rounded-3xl border border-neutral-200 p-6 space-y-4 shadow-2xl">
            <h3 className="text-base font-heading font-bold text-black">Remove Member</h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Are you sure you want to remove <strong>{confirmRemoveTarget.name}</strong>? They will
              lose community membership and their listings in this community will be hidden, while
              any active bookings remain unaffected.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={Boolean(memberActionBusyId)}
                onClick={() => setConfirmRemoveTarget(null)}
                className="flex-1 py-2.5 rounded-full border border-neutral-300 text-xs font-bold text-black"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(memberActionBusyId)}
                onClick={handleConfirmRemoveMember}
                className="flex-1 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
              >
                {memberActionBusyId ? 'Removing...' : 'Confirm Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Member / Applicant Profile Modal */}
      {profileModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xs bg-white rounded-3xl border border-neutral-200 p-6 space-y-4 shadow-2xl text-center relative">
            <button
              type="button"
              onClick={() => setProfileModalUser(null)}
              aria-label="Close profile"
              className="absolute top-4 right-4 p-1.5 rounded-full hover:bg-neutral-100"
            >
              <X className="w-4 h-4" />
            </button>
            {profileModalUser.photoUrl ? (
              <img
                src={profileModalUser.photoUrl}
                alt={profileModalUser.name}
                className="w-16 h-16 rounded-full object-cover mx-auto border border-neutral-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-neutral-100 flex items-center justify-center mx-auto">
                <UserIcon className="w-7 h-7 text-neutral-500" />
              </div>
            )}
            <div>
              <h3 className="text-base font-heading font-bold text-black">
                {profileModalUser.name}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5 capitalize">
                {profileModalUser.role === 'owner'
                  ? 'Creator'
                  : profileModalUser.role === 'moderator'
                    ? 'Administrator'
                    : profileModalUser.role}
              </p>
            </div>
            <div className="flex items-center justify-center gap-4 text-xs pt-2 border-t border-neutral-100">
              <span>
                Trust Score: <strong>{profileModalUser.trustScore ?? 50}</strong>
              </span>
              <span className="text-neutral-400">•</span>
              <span className="text-neutral-500">{profileModalUser.dateLabel}</span>
            </div>
          </div>
        </div>
      )}

      {/* Delete Community Confirmation Dialog */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleDeleteCommunity}
            className="w-full max-w-md bg-white rounded-3xl border border-neutral-200 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-heading font-bold text-black">
                  Delete Community Permanently
                </h3>
                <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                  This action is permanent and cannot be undone. The community will be removed from
                  discovery, all memberships and pending requests will be closed, and invite codes
                  will stop working.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="delete-community-confirm"
                className="block text-xs font-bold text-neutral-800"
              >
                Type <span className="font-mono text-red-700">{community.name}</span> to confirm:
              </label>
              <input
                id="delete-community-confirm"
                type="text"
                value={deleteConfirmName}
                onChange={(e) => {
                  setDeleteConfirmName(e.target.value);
                  setDeleteError(null);
                }}
                placeholder={community.name}
                autoFocus
                className="w-full px-3.5 py-2.5 bg-neutral-50 focus:bg-white border border-neutral-300 focus:border-red-600 rounded-xl text-sm outline-none transition"
              />
            </div>

            {deleteError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingCommunity}
                onClick={() => {
                  setShowDeleteModal(false);
                  setDeleteError(null);
                }}
                className="flex-1 py-2.5 rounded-full border border-neutral-300 hover:border-black text-xs font-bold text-black transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={deletingCommunity || deleteConfirmName.trim() !== community.name.trim()}
                className="flex-1 py-2.5 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition disabled:opacity-40"
              >
                {deletingCommunity ? 'Deleting...' : 'Delete Community'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default CommunityManageScreen;
