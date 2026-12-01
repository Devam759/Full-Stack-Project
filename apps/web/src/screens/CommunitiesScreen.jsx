import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MapPin,
  Search,
  Users,
  Plus,
  ArrowRight,
  Compass,
  SlidersHorizontal,
  ArrowUpDown,
  X,
} from 'lucide-react';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { getSavedUserCoords } from '../constants.js';
import { CreateCommunityModal } from '../components/CreateCommunityModal.jsx';
import { CommunityFilterDrawer } from '../components/CommunityFilterDrawer.jsx';
import { CommunityCard } from '../components/CommunityCard.jsx';
import { CardGridSkeleton } from '../components/Skeleton.jsx';

const DEFAULT_FILTERS = {
  radiusMeters: 25000,
  privacy: 'all', // 'all' | 'public' | 'private'
  approval: 'all', // 'all' | 'auto' | 'admin_approval'
};

const SORT_OPTIONS = [
  { value: 'nearest', label: 'Nearest First' },
  { value: 'members', label: 'Most Members' },
  { value: 'recent', label: 'Recently Created' },
];

export function CommunitiesScreen({ onSelectCommunity, onCreateCommunity }) {
  const { user } = useAuth();
  const [location, setLocation] = useState(null);
  const [locationReady, setLocationReady] = useState(false);
  const [activeTab, setActiveTab] = useState('discover'); // 'discover' | 'joined' | 'created'
  const [nearbyCommunities, setNearbyCommunities] = useState([]);
  const [myCommunities, setMyCommunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionMessage, setActionMessage] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState('nearest');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [joiningId, setJoiningId] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const resolveCityForCoords = useCallback(async (lat, lng, fallbackLabel = 'Nearby Area') => {
    try {
      const revData = await apiRequest(`/locations/reverse?lat=${lat}&lng=${lng}`);
      return { lat, lng, city: revData.city || fallbackLabel };
    } catch {
      return { lat, lng, city: fallbackLabel };
    }
  }, []);

  // Resolve initial location: 1) browser geolocation, 2) saved user.approxLocation, 3) global (null)
  useEffect(() => {
    let active = true;
    const fallbackToSavedOrGlobal = async () => {
      const saved = getSavedUserCoords(user);
      if (saved) {
        const resolved = await resolveCityForCoords(saved.lat, saved.lng, 'Saved Area');
        if (active) setLocation(resolved);
      }
      if (active) setLocationReady(true);
    };

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = Math.round(position.coords.latitude * 100) / 100;
          const lng = Math.round(position.coords.longitude * 100) / 100;
          const resolved = await resolveCityForCoords(lat, lng, 'Current Location');
          if (active) {
            setLocation(resolved);
            setLocationReady(true);
          }
        },
        () => {
          fallbackToSavedOrGlobal();
        },
      );
    } else {
      fallbackToSavedOrGlobal();
    }

    return () => {
      active = false;
    };
  }, [user, resolveCityForCoords]);

  const fetchCommunities = useCallback(
    async (loc, radiusMeters) => {
      setLoading(true);
      setError(null);
      try {
        const discoverUrl = loc
          ? `/communities/nearby?lat=${loc.lat}&lng=${loc.lng}&radius=${radiusMeters}`
          : '/communities/search';
        const [nearbyData, mineData] = await Promise.all([
          apiRequest(discoverUrl),
          user
            ? apiRequest('/communities/mine').catch(() => ({ communities: [] }))
            : Promise.resolve({ communities: [] }),
        ]);
        setNearbyCommunities(nearbyData.communities || []);
        setMyCommunities(mineData.communities || []);
      } catch (err) {
        setError(toFriendlyErrorMessage(err, 'Could not load communities right now.'));
        setNearbyCommunities([]);
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (!locationReady) return;
    fetchCommunities(location, filters.radiusMeters);
  }, [locationReady, location, filters.radiusMeters, fetchCommunities]);

  // Debounced location suggestions while typing in the search bar
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setLocationSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      try {
        const data = await apiRequest(`/locations/search?q=${encodeURIComponent(q)}`);
        setLocationSuggestions((data.results || []).slice(0, 5));
      } catch {
        setLocationSuggestions([]);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleUseCurrentLocation = () => {
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = Math.round(position.coords.latitude * 100) / 100;
          const lng = Math.round(position.coords.longitude * 100) / 100;
          const resolved = await resolveCityForCoords(lat, lng, 'Current Location');
          setLocation(resolved);
          setLocationReady(true);
        },
        () => {
          setActionMessage(
            'Location permission was denied. Search for your city or area in the search bar.',
          );
        },
      );
    }
  };

  const handleSelectLocationSuggestion = (res) => {
    setLocation({ lat: res.lat, lng: res.lng, city: res.city });
    setSearchQuery('');
    setLocationSuggestions([]);
  };

  const handleJoinCommunity = async (community) => {
    const commId = community.id || community._id;
    if (!user) {
      setActionMessage('Please log in to join or request membership in a community.');
      return;
    }
    setJoiningId(commId);
    setActionMessage(null);
    try {
      const res = await apiRequest(`/communities/${commId}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      const nextStatus = res.status === 'pending' ? 'pending' : 'active';
      setNearbyCommunities((prev) =>
        prev.map((c) => {
          const id = c.id || c._id;
          if (id !== commId) return c;
          return {
            ...c,
            membershipStatus: nextStatus,
            memberCount: nextStatus === 'active' ? (c.memberCount ?? 0) + 1 : c.memberCount,
          };
        }),
      );
      if (nextStatus === 'active') {
        const mineData = await apiRequest('/communities/mine').catch(() => null);
        if (mineData?.communities) setMyCommunities(mineData.communities);
        setActionMessage(`Joined ${community.name}.`);
      } else {
        setActionMessage(`Membership request sent to ${community.name}.`);
      }
    } catch (err) {
      setActionMessage(toFriendlyErrorMessage(err, 'Could not complete membership request.'));
    } finally {
      setJoiningId(null);
    }
  };

  const createdCommunities = useMemo(
    () => myCommunities.filter((c) => c.isOwner || c.userRole === 'owner'),
    [myCommunities],
  );

  const sourceList = useMemo(() => {
    if (activeTab === 'joined') return myCommunities;
    if (activeTab === 'created') return createdCommunities;
    return nearbyCommunities;
  }, [activeTab, nearbyCommunities, myCommunities, createdCommunities]);

  const displayedCommunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = sourceList.filter((comm) => {
      if (filters.privacy !== 'all' && comm.type !== filters.privacy) return false;
      if (filters.approval !== 'all') {
        const commApproval =
          comm.membershipApproval || (comm.type === 'private' ? 'admin_approval' : 'auto');
        if (commApproval !== filters.approval) return false;
      }
      if (q) {
        const haystack = [comm.name, comm.city, comm.locality, comm.description]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'members') {
      sorted.sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
    } else if (sortBy === 'recent') {
      sorted.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime(),
      );
    }
    return sorted;
  }, [sourceList, filters, searchQuery, sortBy]);

  const activeFilterCount =
    (filters.radiusMeters !== DEFAULT_FILTERS.radiusMeters ? 1 : 0) +
    (filters.privacy !== 'all' ? 1 : 0) +
    (filters.approval !== 'all' ? 1 : 0);

  const clearAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSearchQuery('');
  };

  const handleOpenCreate = () => {
    if (onCreateCommunity) {
      onCreateCommunity();
    } else {
      setShowCreateModal(true);
    }
  };

  return (
    <div className="max-w-[1240px] mx-auto pb-24 space-y-7">
      {/* 1. Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-heading font-black tracking-tight text-[#171717]">
            Communities
          </h1>
          <p className="text-sm text-[#777777] mt-1">
            Discover local circles and connect with people around you.
          </p>
        </div>

        {user && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="group self-start sm:self-auto inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#171717] hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold hover:-translate-y-0.5 transition-all motion-reduce:transition-none motion-reduce:transform-none shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Community</span>
          </button>
        )}
      </header>

      {/* 2. Search Bar (Browse Items style) + Location Row */}
      <section className="space-y-3">
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-[#777777] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search communities, locations or interests..."
                aria-label="Search communities"
                className="w-full h-12 pl-12 pr-10 bg-white border border-[#E4E4E1] focus:border-[#171717] rounded-2xl text-sm text-[#171717] placeholder:text-[#777777] outline-none transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setLocationSuggestions([]);
                  }}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-[#F0F0EE] text-[#777777] hover:text-[#171717]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className="h-12 px-5 rounded-2xl bg-white border border-[#E4E4E1] hover:border-[#171717] text-xs font-bold text-[#171717] inline-flex items-center gap-2 transition shrink-0"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#171717] text-white text-[10px] font-bold">
                  {activeFilterCount}
                </span>
              )}
            </button>
          </div>

          {/* Location Suggestions Dropdown while typing */}
          {locationSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 sm:right-32 mt-2 z-20 bg-white border border-[#E4E4E1] rounded-2xl shadow-lg divide-y divide-[#E4E4E1] max-h-60 overflow-y-auto">
              <div className="px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-[#777777] bg-[#F3F3F1]">
                Switch area to
              </div>
              {locationSuggestions.map((res, i) => (
                <button
                  key={`${res.label}-${i}`}
                  type="button"
                  onClick={() => handleSelectLocationSuggestion(res)}
                  className="w-full text-left px-4 py-2.5 hover:bg-[#F0F0EE] text-xs text-[#171717] flex items-center gap-2.5 transition"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#777777] shrink-0" />
                  <span className="truncate">{res.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Current Area & Use My Location */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#777777]">Current Area:</span>
            <span className="inline-flex items-center gap-1.5 font-bold text-[#171717] bg-white px-3 py-1 rounded-lg border border-[#E4E4E1]">
              <MapPin className="w-3.5 h-3.5 text-[#171717]" />
              <span>{location?.city || 'All Locations'}</span>
            </span>
          </div>

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            className="text-xs text-[#171717] hover:underline font-bold inline-flex items-center gap-1.5 transition"
          >
            <Compass className="w-4 h-4" />
            <span>Use My Location</span>
          </button>
        </div>
      </section>

      {/* 3. Navigation Tabs (Discover / Joined / Created by You) */}
      <nav
        aria-label="Community views"
        className="flex items-center gap-6 border-b border-[#E4E4E1]"
      >
        {[
          { id: 'discover', label: 'Discover' },
          { id: 'joined', label: `Joined${user ? ` (${myCommunities.length})` : ''}` },
          {
            id: 'created',
            label: `Created by You${user ? ` (${createdCommunities.length})` : ''}`,
          },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`relative pb-3 text-xs sm:text-sm font-bold transition-colors ${
                active ? 'text-[#171717]' : 'text-[#777777] hover:text-[#171717]'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`absolute left-0 right-0 bottom-0 h-0.5 bg-[#171717] transition-all duration-200 motion-reduce:transition-none ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                }`}
              />
            </button>
          );
        })}
      </nav>

      {actionMessage && (
        <div className="px-4 py-3 rounded-2xl bg-white border border-[#E4E4E1] text-xs font-semibold text-[#171717] flex items-center justify-between gap-3">
          <span>{actionMessage}</span>
          <button
            type="button"
            onClick={() => setActionMessage(null)}
            aria-label="Dismiss message"
            className="p-1 rounded-full hover:bg-[#F0F0EE]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="px-4 py-3 rounded-2xl bg-white border border-[#171717] text-xs font-semibold text-[#171717]">
          {error}
        </div>
      )}

      {/* 5. Community Discovery Section */}
      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-heading font-bold text-[#171717]">
              {location ? `Communities near ${location.city}` : 'All Communities'}
            </h2>
            <p className="text-xs sm:text-sm text-[#777777] mt-0.5">
              Discover groups in your area.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-2.5 w-full lg:w-auto">
            <span className="text-xs font-semibold text-[#777777] shrink-0">
              {displayedCommunities.length}{' '}
              {displayedCommunities.length === 1 ? 'community' : 'communities'}
            </span>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <select
                value={filters.radiusMeters}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, radiusMeters: Number(e.target.value) }))
                }
                aria-label="Distance radius"
                className="w-full sm:w-auto px-2.5 sm:px-3.5 py-2 bg-white border border-[#E4E4E1] hover:border-[#171717] rounded-xl text-xs font-bold text-[#171717] outline-none cursor-pointer transition"
              >
                <option value={1000}>Within 1 km</option>
                <option value={5000}>Within 5 km</option>
                <option value={10000}>Within 10 km</option>
                <option value={25000}>Within 25 km</option>
                <option value={50000}>Within 50 km</option>
              </select>

              <div className="relative w-full sm:w-auto">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#777777] absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  aria-label="Sort communities"
                  className="w-full sm:w-auto pl-7 sm:pl-8 pr-2.5 sm:pr-4 py-2 bg-white border border-[#E4E4E1] hover:border-[#171717] rounded-xl text-xs font-bold text-[#171717] outline-none cursor-pointer transition truncate"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Grid / Loading / Empty States */}
        {loading ? (
          <CardGridSkeleton count={6} columns={2} />
        ) : displayedCommunities.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E4E4E1] p-12 text-center space-y-4 max-w-xl mx-auto">
            <div className="inline-flex p-4 rounded-full bg-[#F3F3F1] text-[#777777]">
              <Users className="w-7 h-7" />
            </div>

            {activeTab === 'joined' ? (
              <>
                <h3 className="text-base font-heading font-bold text-[#171717]">
                  You haven&apos;t joined any communities yet.
                </h3>
                <p className="text-xs text-[#777777] max-w-sm mx-auto">
                  Explore local circles nearby to start borrowing and lending with neighbors.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('discover')}
                  className="py-2.5 px-6 rounded-lg bg-[#171717] hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-2 transition"
                >
                  <span>Explore Communities</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            ) : activeTab === 'created' ? (
              <>
                <h3 className="text-base font-heading font-bold text-[#171717]">
                  You haven&apos;t created any communities yet.
                </h3>
                <p className="text-xs text-[#777777] max-w-sm mx-auto">
                  Start a circle for your campus, apartment complex, or hobby group.
                </p>
                {user && (
                  <button
                    type="button"
                    onClick={handleOpenCreate}
                    className="py-2.5 px-6 rounded-lg bg-[#171717] hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-2 transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Community</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <h3 className="text-base font-heading font-bold text-[#171717]">
                  No communities found
                </h3>
                <p className="text-xs text-[#777777] max-w-sm mx-auto">
                  Couldn&apos;t find any communities matching your search. Try changing your
                  location or filters.
                </p>
                {(activeFilterCount > 0 || searchQuery) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="py-2.5 px-6 rounded-lg border border-[#171717] text-[#171717] hover:bg-[#171717] hover:text-white text-xs font-bold transition"
                  >
                    Clear All Filters
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {displayedCommunities.map((comm) => (
              <CommunityCard
                key={comm.id || comm._id}
                community={comm}
                onOpen={onSelectCommunity}
                onJoin={handleJoinCommunity}
                joiningId={joiningId}
              />
            ))}
          </div>
        )}
      </section>

      {/* Filter Drawer */}
      <CommunityFilterDrawer
        isOpen={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        filters={filters}
        onApply={(nextFilters) => setFilters(nextFilters)}
        onClearAll={clearAllFilters}
        resultCount={displayedCommunities.length}
      />

      {/* Create Community Modal Fallback */}
      {showCreateModal && (
        <CreateCommunityModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={(newComm) => {
            fetchCommunities(location, filters.radiusMeters);
            onSelectCommunity(newComm._id);
          }}
          initialLocation={location ? [location.lng, location.lat] : undefined}
          initialCity={location?.city || ''}
        />
      )}
    </div>
  );
}

export default CommunitiesScreen;
