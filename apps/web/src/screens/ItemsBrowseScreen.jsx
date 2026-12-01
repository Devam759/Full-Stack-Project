import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Plus,
  SlidersHorizontal,
  Tag,
  ArrowUpDown,
  LayoutGrid,
  List,
  X,
} from 'lucide-react';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import AdSlot from '../components/AdSlot.jsx';
import { CardGridSkeleton } from '../components/Skeleton.jsx';
import { MarketplaceSidebar } from '../components/MarketplaceSidebar.jsx';
import { MarketplaceItemCard } from '../components/MarketplaceItemCard.jsx';
import { formatDisplayDate } from '../components/AvailabilityCalendar.jsx';
import { BROWSE_CATEGORIES as CATEGORIES, getSavedUserCoords } from '../constants.js';

const SORT_OPTIONS = [
  { id: 'recommended', label: 'Recommended' },
  { id: 'recent', label: 'Recently Added' },
  { id: 'price_asc', label: 'Price: Low to High' },
  { id: 'price_desc', label: 'Price: High to Low' },
  { id: 'nearest', label: 'Nearest First' },
  { id: 'highest_rated', label: 'Highest Rated' },
  { id: 'popular', label: 'Most Popular' },
];

const DEFAULT_FILTERS = {
  priceType: 'any',
  minPriceRupees: '',
  maxPriceRupees: '',
  condition: '',
  radiusKm: 10,
  fromDate: '',
  toDate: '',
  pickupOption: '',
  minOwnerRating: '',
};

export function ItemsBrowseScreen({ onSelectItem, onCreateItem }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Discovery controls
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [userCoords, setUserCoords] = useState(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const requestSeqRef = useRef(0);
  const initialMountRef = useRef(true);

  const handleFilterChange = (key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearAllFilters = () => {
    setFilters(DEFAULT_FILTERS);
    setSelectedCategory('');
    setSearchTerm('');
    setSortBy('recommended');
  };

  const activeFilterChips = [];
  if (selectedCategory) {
    const label = CATEGORIES.find((c) => c.id === selectedCategory)?.label || selectedCategory;
    activeFilterChips.push({
      key: 'category',
      label: `Category: ${label}`,
      onRemove: () => setSelectedCategory(''),
    });
  }
  if (filters.priceType !== 'any') {
    activeFilterChips.push({
      key: 'priceType',
      label: `Price: ${filters.priceType === 'free' ? 'Free' : 'Paid'}`,
      onRemove: () => handleFilterChange('priceType', 'any'),
    });
  }
  if (filters.minPriceRupees !== '' || filters.maxPriceRupees !== '') {
    activeFilterChips.push({
      key: 'priceRange',
      label: `₹${filters.minPriceRupees || 0} – ₹${filters.maxPriceRupees || '∞'}`,
      onRemove: () => {
        handleFilterChange('minPriceRupees', '');
        handleFilterChange('maxPriceRupees', '');
      },
    });
  }
  if (filters.condition) {
    activeFilterChips.push({
      key: 'condition',
      label: `Condition: ${filters.condition.replace('_', ' ')}`,
      onRemove: () => handleFilterChange('condition', ''),
    });
  }
  if (filters.fromDate && filters.toDate) {
    activeFilterChips.push({
      key: 'dates',
      label: `${formatDisplayDate(filters.fromDate)} – ${formatDisplayDate(filters.toDate)}`,
      onRemove: () => {
        handleFilterChange('fromDate', '');
        handleFilterChange('toDate', '');
      },
    });
  }
  if (filters.pickupOption) {
    activeFilterChips.push({
      key: 'pickup',
      label: filters.pickupOption === 'delivery' ? 'Delivery Available' : 'Self Pickup',
      onRemove: () => handleFilterChange('pickupOption', ''),
    });
  }
  if (filters.minOwnerRating) {
    activeFilterChips.push({
      key: 'rating',
      label: `${filters.minOwnerRating}+ Stars`,
      onRemove: () => handleFilterChange('minOwnerRating', ''),
    });
  }

  // Detect user geolocation if allowed, else fall back to saved user.approxLocation (or global if unset)
  useEffect(() => {
    const saved = getSavedUserCoords(user);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setUserCoords({
            lat: Number(pos.coords.latitude.toFixed(2)),
            lng: Number(pos.coords.longitude.toFixed(2)),
          });
        },
        () => {
          if (saved) setUserCoords(saved);
        },
      );
    } else if (saved) {
      setUserCoords(saved);
    }
  }, [user]);

  const buildQueryParams = useCallback(
    (includeGeo) => {
      const params = new URLSearchParams();
      if (searchTerm.trim()) params.set('q', searchTerm.trim());
      if (selectedCategory) params.set('category', selectedCategory);
      if (sortBy) params.set('sort', sortBy);
      if (filters.priceType && filters.priceType !== 'any') {
        params.set('priceType', filters.priceType);
      }
      if (filters.minPriceRupees !== '' && !Number.isNaN(Number(filters.minPriceRupees))) {
        params.set('minPrice', Math.max(0, Math.round(Number(filters.minPriceRupees) * 100)));
      }
      if (filters.maxPriceRupees !== '' && !Number.isNaN(Number(filters.maxPriceRupees))) {
        params.set('maxPrice', Math.max(0, Math.round(Number(filters.maxPriceRupees) * 100)));
      }
      if (filters.condition) params.set('condition', filters.condition);
      if (filters.pickupOption) params.set('pickupOption', filters.pickupOption);
      if (filters.minOwnerRating) params.set('minOwnerRating', filters.minOwnerRating);
      if (includeGeo && userCoords) {
        params.set('lat', userCoords.lat);
        params.set('lng', userCoords.lng);
        params.set('radius', filters.radiusKm);
      }
      if (filters.fromDate && filters.toDate) {
        params.set('from', filters.fromDate);
        params.set('to', filters.toDate);
      }
      return params;
    },
    [searchTerm, selectedCategory, sortBy, filters, userCoords],
  );

  const fetchItems = useCallback(async () => {
    const reqId = ++requestSeqRef.current;
    setLoading(true);
    setError(null);

    try {
      const queryParams = buildQueryParams(true);
      const data = await apiRequest(`/items?${queryParams.toString()}`);
      if (reqId !== requestSeqRef.current) return;
      let fetched = data.items || [];

      if (fetched.length === 0 && userCoords) {
        const fallbackParams = buildQueryParams(false);
        const fallbackData = await apiRequest(`/items?${fallbackParams.toString()}`);
        if (reqId !== requestSeqRef.current) return;
        fetched = fallbackData.items || [];
      }

      setItems(fetched);
    } catch (err) {
      if (reqId !== requestSeqRef.current) return;
      setError(toFriendlyErrorMessage(err, 'Unable to load items right now.'));
    } finally {
      if (reqId === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [buildQueryParams, userCoords]);

  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      fetchItems();
      return undefined;
    }
    const timer = setTimeout(() => {
      fetchItems();
    }, 350);
    return () => clearTimeout(timer);
  }, [fetchItems]);

  return (
    <div className="pb-24 space-y-6">
      {/* Schema.org ItemList JSON-LD */}
      {items.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'ItemList',
              itemListElement: items.slice(0, 10).map((item, idx) => ({
                '@type': 'ListItem',
                position: idx + 1,
                item: {
                  '@type': 'Product',
                  name: item.title,
                  description: item.description,
                  image: item.photos?.[0],
                  offers: {
                    '@type': 'Offer',
                    price: (item.rentPerDayPaise / 100).toFixed(2),
                    priceCurrency: 'INR',
                    availability: item.isAvailable
                      ? 'https://schema.org/InStock'
                      : 'https://schema.org/OutOfStock',
                  },
                },
              })),
            }),
          }}
        />
      )}

      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-heading font-black tracking-tight text-black">
            Borrow more. Buy less.
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Discover things you need from people around you.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateItem}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-5 py-3 bg-black hover:bg-neutral-800 text-white text-xs font-bold rounded-lg transition shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>List Item</span>
        </button>
      </div>

      {/* 2. Prominent Search Bar */}
      <div className="relative">
        <Search className="w-5 h-5 text-neutral-400 absolute left-4 top-3.5 pointer-events-none" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search cameras, power drills, camping tents, board games..."
          aria-label="Search items"
          className="w-full pl-12 pr-12 py-3.5 bg-white border border-neutral-200 rounded-2xl text-sm text-black placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-black/10 focus:border-black shadow-xs"
        />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="absolute right-3.5 top-3 p-1 rounded-full hover:bg-neutral-100 text-neutral-400 hover:text-black"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Top Home Banner Ad Placement */}
      <AdSlot placement="home_banner" currentScreen="items" />

      {/* Mobile / Tablet Category Strip + Filter Drawer Trigger */}
      <div className="lg:hidden space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-black text-white text-xs font-bold shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filters</span>
            {activeFilterChips.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-lg bg-amber-400 text-black text-[10px]">
                {activeFilterChips.length}
              </span>
            )}
          </button>

          <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none text-xs">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id || 'all'}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`whitespace-nowrap px-3.5 py-2 rounded-full font-semibold transition border ${
                  selectedCategory === cat.id
                    ? 'bg-black text-white border-black'
                    : 'bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Main Two-Column Marketplace Layout */}
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* LEFT COLUMN: Persistent Desktop Sidebar */}
        <div className="hidden lg:block w-[272px] shrink-0">
          <MarketplaceSidebar
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            filters={filters}
            onChangeFilter={handleFilterChange}
            onClearAll={clearAllFilters}
            activeFilterCount={activeFilterChips.length}
          />
        </div>

        {/* RIGHT COLUMN: Main Item Discovery Area */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Discovery Toolbar */}
          <div className="bg-white border border-neutral-200 rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-base font-heading font-bold text-black">Available Items</h2>
              {!loading && (
                <span className="text-xs font-semibold text-neutral-500">
                  ({items.length} {items.length === 1 ? 'item' : 'items'})
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {/* Sort Dropdown */}
              <div className="relative">
                <ArrowUpDown className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-2.5 pointer-events-none" />
                <select
                  aria-label="Sort items"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="pl-8 pr-3 py-2 bg-neutral-50 hover:bg-white border border-neutral-200 rounded-xl text-xs font-bold text-neutral-800 focus:outline-none focus:border-black cursor-pointer"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Grid / List Toggle */}
              <div className="inline-flex rounded-xl border border-neutral-200 p-0.5 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'grid'
                      ? 'bg-white text-black shadow-xs'
                      : 'text-neutral-400 hover:text-black'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  className={`p-1.5 rounded-lg transition ${
                    viewMode === 'list'
                      ? 'bg-white text-black shadow-xs'
                      : 'text-neutral-400 hover:text-black'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Applied Filter Chips */}
          {activeFilterChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-neutral-200 hover:border-black text-xs font-semibold text-neutral-800 transition shadow-xs"
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3 text-neutral-400" />
                </button>
              ))}
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-bold text-neutral-500 hover:text-black underline ml-1"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Error State */}
          {error && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl text-xs font-medium">
              {error}
            </div>
          )}

          {/* Loading State */}
          {loading && <CardGridSkeleton count={6} columns={3} />}

          {/* Empty State */}
          {!loading && !error && items.length === 0 && (
            <div className="py-16 text-center bg-white border border-dashed border-neutral-200 rounded-xl p-8 space-y-3">
              <Tag className="w-8 h-8 text-neutral-300 mx-auto" />
              <h3 className="font-heading font-bold text-black text-base">No items found</h3>
              <p className="text-xs text-neutral-500 max-w-sm mx-auto">
                {searchTerm || activeFilterChips.length > 0
                  ? 'Try adjusting your search keywords or clearing some sidebar filters.'
                  : 'Be the first in your community to list an item for others to borrow!'}
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                {(searchTerm || activeFilterChips.length > 0) && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-4 py-2 rounded-lg border border-neutral-200 text-xs font-bold text-neutral-800 hover:bg-neutral-50"
                  >
                    Reset filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCreateItem}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-black text-white text-xs font-bold rounded-lg hover:bg-neutral-800 transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>List an Item</span>
                </button>
              </div>
            </div>
          )}

          {/* Search Results Ad Placement */}
          <AdSlot placement="search_results" currentScreen="items" />

          {/* Items 3-Column Grid / List */}
          {!loading && !error && items.length > 0 && (
            <div
              className={
                viewMode === 'list' ? 'space-y-4' : 'grid grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-6'
              }
            >
              {items.map((item) => (
                <MarketplaceItemCard
                  key={item._id}
                  item={item}
                  viewMode={viewMode}
                  onSelect={onSelectItem}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Mobile / Tablet Filter Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileDrawerOpen(false)} />
          <div className="relative ml-auto w-full max-w-sm bg-neutral-50 h-full overflow-y-auto p-4 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between bg-white px-4 py-3 rounded-2xl border border-neutral-200">
              <span className="font-heading font-bold text-sm text-black">Filter Items</span>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-neutral-100"
                aria-label="Close filters"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <MarketplaceSidebar
              hideCategories
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              filters={filters}
              onChangeFilter={handleFilterChange}
              onClearAll={clearAllFilters}
              activeFilterCount={activeFilterChips.length}
            />
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="w-full py-3 bg-black text-white rounded-full text-xs font-bold shadow-sm"
            >
              Show {items.length} results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ItemsBrowseScreen;
