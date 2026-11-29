import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutGrid,
  BookOpen,
  Cpu,
  Home,
  Wrench,
  Dumbbell,
  Tent,
  Dice5,
  PartyPopper,
  Shirt,
  Music,
  Package,
  ChevronDown,
  Calendar,
  X,
} from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';
import { BROWSE_CATEGORIES } from '../constants.js';
import {
  AvailabilityCalendar,
  getTodayISTString,
  addMonthsToMonthStr,
  formatDisplayDate,
} from './AvailabilityCalendar.jsx';

const CATEGORY_ICONS = {
  '': LayoutGrid,
  books_and_study: BookOpen,
  electronics_and_gadgets: Cpu,
  home_and_kitchen: Home,
  tools_and_diy: Wrench,
  sports_and_fitness: Dumbbell,
  outdoor_and_camping: Tent,
  board_games_and_hobbies: Dice5,
  party_and_events: PartyPopper,
  clothing_and_costumes: Shirt,
  musical_instruments: Music,
  other: Package,
};

function FilterSection({ title, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-neutral-100 py-3.5 last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between text-xs font-bold text-neutral-900"
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="mt-3 space-y-2">{children}</div>}
    </div>
  );
}

export function MarketplaceSidebar({
  selectedCategory,
  onSelectCategory,
  filters,
  onChangeFilter,
  onClearAll,
  activeFilterCount,
  hideCategories = false,
}) {
  const [categoriesExpanded, setCategoriesExpanded] = useState(false);
  const [activeDatePicker, setActiveDatePicker] = useState(null); // null | 'from' | 'to'
  const INITIAL_CATEGORY_COUNT = 5;
  const visibleCategories = categoriesExpanded
    ? BROWSE_CATEGORIES
    : BROWSE_CATEGORIES.slice(0, INITIAL_CATEGORY_COUNT);
  const currentMonthStr = getTodayISTString().slice(0, 7);
  const maxMonthStr = addMonthsToMonthStr(
    currentMonthStr,
    BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD,
  );
  const [calendarBaseMonth, setCalendarBaseMonth] = useState(currentMonthStr);
  const dateContainerRef = useRef(null);

  useEffect(() => {
    if (!activeDatePicker) return undefined;
    const handleOutside = (e) => {
      if (dateContainerRef.current && !dateContainerRef.current.contains(e.target)) {
        setActiveDatePicker(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setActiveDatePicker(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [activeDatePicker]);

  return (
    <aside className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs space-y-6">
      {/* A. Browse Categories */}
      {!hideCategories && (
        <div>
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 mb-3">
            Browse Categories
          </h2>
          <nav aria-label="Item categories" className="space-y-0.5">
            {visibleCategories.map((cat) => {
              const Icon = CATEGORY_ICONS[cat.id] || Package;
              const isSelected = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id || 'all'}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition text-left ${
                    isSelected
                      ? 'bg-neutral-100 text-black font-bold'
                      : 'text-neutral-600 hover:bg-neutral-50 hover:text-black font-medium'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isSelected ? 'text-black' : 'text-neutral-400'}`}
                  />
                  <span className="truncate">{cat.label}</span>
                </button>
              );
            })}
          </nav>

          {BROWSE_CATEGORIES.length > INITIAL_CATEGORY_COUNT && (
            <button
              type="button"
              onClick={() => setCategoriesExpanded((e) => !e)}
              aria-expanded={categoriesExpanded}
              className="mt-2 w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-neutral-600 hover:bg-neutral-50 hover:text-black transition"
            >
              <span>{categoriesExpanded ? 'Show fewer' : 'Show all categories'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-neutral-400 transition-transform ${
                  categoriesExpanded ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}
        </div>
      )}

      {/* B. Filters */}
      <div className={!hideCategories ? 'pt-4 border-t border-neutral-200' : ''}>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
            Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
          </h2>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-bold text-neutral-600 hover:text-black underline"
            >
              Clear All
            </button>
          )}
        </div>

        {/* Price Type */}
        <FilterSection title="Price Type">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'any', label: 'Any' },
              { id: 'free', label: 'Free' },
              { id: 'paid', label: 'Paid' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeFilter('priceType', opt.id)}
                className={`py-1.5 rounded-lg text-xs font-semibold border transition ${
                  filters.priceType === opt.id
                    ? 'bg-black text-white border-black'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FilterSection>

        {/* Price Range */}
        <FilterSection title="Price Range (₹ / day)">
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min="0"
              placeholder="Min ₹"
              aria-label="Minimum price"
              value={filters.minPriceRupees}
              onChange={(e) => onChangeFilter('minPriceRupees', e.target.value)}
              className="w-full px-2.5 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs focus:bg-white focus:border-black outline-none"
            />
            <input
              type="number"
              min="0"
              placeholder="Max ₹"
              aria-label="Maximum price"
              value={filters.maxPriceRupees}
              onChange={(e) => onChangeFilter('maxPriceRupees', e.target.value)}
              className="w-full px-2.5 py-2 bg-neutral-50 border border-neutral-200 rounded-lg text-xs focus:bg-white focus:border-black outline-none"
            />
          </div>
        </FilterSection>

        {/* Item Condition */}
        <FilterSection title="Item Condition">
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: '', label: 'Any' },
              { id: 'new', label: 'New' },
              { id: 'like_new', label: 'Like New' },
              { id: 'good', label: 'Good' },
              { id: 'fair', label: 'Fair' },
            ].map((opt) => (
              <button
                key={opt.id || 'any'}
                type="button"
                onClick={() => onChangeFilter('condition', opt.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition text-center ${
                  filters.condition === opt.id
                    ? 'bg-black text-white border-black'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FilterSection>

        {/* Distance Radius */}
        <FilterSection title="Distance Radius">
          <div className="flex justify-between items-center text-xs mb-1">
            <span className="text-neutral-500">Within</span>
            <span className="font-bold text-black">{filters.radiusKm} km</span>
          </div>
          <input
            type="range"
            min="1"
            max={BUSINESS_CONFIG.MAX_SEARCH_RADIUS_KM}
            value={filters.radiusKm}
            onChange={(e) => onChangeFilter('radiusKm', Number(e.target.value))}
            aria-label="Distance Radius"
            className="w-full accent-black"
          />
        </FilterSection>

        {/* Availability Dates (Floating Single-Month Airbnb Calendar) */}
        <FilterSection title="Availability">
          <div ref={dateContainerRef} className="relative space-y-2">
            <div>
              <span className="block text-[11px] font-semibold text-neutral-500 mb-1">
                Available From
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (filters.fromDate) setCalendarBaseMonth(filters.fromDate.slice(0, 7));
                    setActiveDatePicker((prev) => (prev === 'from' ? null : 'from'));
                  }}
                  className={`flex-1 flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs transition text-left ${
                    activeDatePicker === 'from'
                      ? 'border-black bg-white text-black font-semibold ring-1 ring-black'
                      : filters.fromDate
                        ? 'border-neutral-300 bg-white text-black font-semibold'
                        : 'border-neutral-200 bg-neutral-50 hover:bg-white text-neutral-500'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="truncate">
                    {filters.fromDate ? formatDisplayDate(filters.fromDate) : 'Select start'}
                  </span>
                </button>
                {filters.fromDate && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeFilter('fromDate', '');
                      onChangeFilter('toDate', '');
                    }}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-100 text-neutral-500"
                    aria-label="Clear Available From"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-neutral-500 mb-1">
                Available To
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (filters.toDate) setCalendarBaseMonth(filters.toDate.slice(0, 7));
                    else if (filters.fromDate) setCalendarBaseMonth(filters.fromDate.slice(0, 7));
                    setActiveDatePicker((prev) => (prev === 'to' ? null : 'to'));
                  }}
                  className={`flex-1 flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs transition text-left ${
                    activeDatePicker === 'to'
                      ? 'border-black bg-white text-black font-semibold ring-1 ring-black'
                      : filters.toDate
                        ? 'border-neutral-300 bg-white text-black font-semibold'
                        : 'border-neutral-200 bg-neutral-50 hover:bg-white text-neutral-500'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="truncate">
                    {filters.toDate ? formatDisplayDate(filters.toDate) : 'Select return'}
                  </span>
                </button>
                {filters.toDate && (
                  <button
                    type="button"
                    onClick={() => onChangeFilter('toDate', '')}
                    className="p-2 rounded-lg border border-neutral-200 hover:bg-neutral-100 text-neutral-500"
                    aria-label="Clear Available To"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {activeDatePicker && (
              <div className="absolute left-0 top-full mt-2 z-50 w-[300px] sm:w-[320px] shadow-2xl rounded-3xl bg-white">
                <AvailabilityCalendar
                  singleMonth
                  showLegend={false}
                  selectionMode={activeDatePicker === 'from' ? 'start' : 'end'}
                  baseMonth={calendarBaseMonth}
                  minMonth={currentMonthStr}
                  maxBaseMonth={maxMonthStr}
                  availabilityByMonth={{}}
                  startDate={filters.fromDate}
                  endDate={filters.toDate}
                  minDays={1}
                  maxDays={BUSINESS_CONFIG.MAX_BOOKING_DAYS || 30}
                  onSelectRange={(newStart, newEnd) => {
                    onChangeFilter('fromDate', newStart);
                    onChangeFilter('toDate', newEnd);
                    if (activeDatePicker === 'from') {
                      setActiveDatePicker('to');
                    } else if (newEnd) {
                      setActiveDatePicker(null);
                    }
                  }}
                  onMonthChange={(offset) => {
                    const nextBase = addMonthsToMonthStr(calendarBaseMonth, offset);
                    if (nextBase >= currentMonthStr && nextBase <= maxMonthStr) {
                      setCalendarBaseMonth(nextBase);
                    }
                  }}
                />
              </div>
            )}
          </div>
        </FilterSection>

        {/* Pickup Options */}
        <FilterSection title="Pickup Options" defaultOpen={false}>
          <div className="space-y-1.5">
            {[
              { id: '', label: 'Any Option' },
              { id: 'self_pickup', label: 'Self Pickup' },
              { id: 'delivery', label: 'Delivery Available' },
            ].map((opt) => (
              <button
                key={opt.id || 'any'}
                type="button"
                onClick={() => onChangeFilter('pickupOption', opt.id)}
                className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  filters.pickupOption === opt.id
                    ? 'bg-black text-white border-black'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FilterSection>

        {/* Owner Rating */}
        <FilterSection title="Owner Rating" defaultOpen={false}>
          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: '', label: 'Any' },
              { id: '3', label: '3+ Stars' },
              { id: '4', label: '4+ Stars' },
              { id: '5', label: '5 Stars' },
            ].map((opt) => (
              <button
                key={opt.id || 'any'}
                type="button"
                onClick={() => onChangeFilter('minOwnerRating', opt.id)}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition text-center ${
                  filters.minOwnerRating === opt.id
                    ? 'bg-black text-white border-black'
                    : 'bg-neutral-50 text-neutral-700 border-neutral-200 hover:bg-neutral-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </FilterSection>
      </div>
    </aside>
  );
}

export default MarketplaceSidebar;
