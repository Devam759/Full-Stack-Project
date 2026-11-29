import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  MapPin,
  AlertTriangle,
  Clock,
  Star,
  Flag,
  Pencil,
  PauseCircle,
  PlayCircle,
  Trash2,
  Calendar,
  CalendarOff,
  X,
} from 'lucide-react';
import { formatPaise, BUSINESS_CONFIG } from '@borrowloop/shared';
import { useAuth } from '../context/AuthContext.jsx';
import TrustBadge from '../components/TrustBadge.jsx';
import ReportModal from '../components/ReportModal.jsx';
import AdSlot from '../components/AdSlot.jsx';
import { DetailPageSkeleton } from '../components/Skeleton.jsx';
import {
  AvailabilityCalendar,
  getTodayISTString,
  addMonthsToMonthStr,
  formatDisplayDate,
  getDaysCountInclusive,
  enumerateDateStrings,
} from '../components/AvailabilityCalendar.jsx';
import { ManageAvailabilityPanel } from '../components/ManageAvailabilityPanel.jsx';
import { apiRequest, toFriendlyErrorMessage } from '../api/client.js';

export function ItemDetailScreen({ itemId, onBack, onRequestBooking, onEditItem, onDeleted }) {
  const { user } = useAuth();
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showReportModal, setShowReportModal] = useState(false);
  const [ownerActionLoading, setOwnerActionLoading] = useState(false);
  const [ownerActionError, setOwnerActionError] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showManageAvailability, setShowManageAvailability] = useState(false);
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityError, setAvailabilityError] = useState(null);

  // Active Photo Carousel index
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  // Two-month Availability Calendar State (IST)
  const currentMonthStr = getTodayISTString().slice(0, 7);
  const maxMonthStr = addMonthsToMonthStr(
    currentMonthStr,
    BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD,
  );
  const maxBaseMonth = addMonthsToMonthStr(
    currentMonthStr,
    Math.max(0, BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD - 1),
  );
  const [baseMonth, setBaseMonth] = useState(currentMonthStr);
  const [availabilityByMonth, setAvailabilityByMonth] = useState({});
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [activeDateField, setActiveDateField] = useState(null); // null | 'start' | 'end'
  const [showMobileSummary, setShowMobileSummary] = useState(false);
  const [reservationError, setReservationError] = useState(null);
  const [validatingBooking, setValidatingBooking] = useState(false);
  const datePickerRef = useRef(null);

  useEffect(() => {
    if (!activeDateField) return undefined;
    const handleOutside = (e) => {
      if (datePickerRef.current && !datePickerRef.current.contains(e.target)) {
        setActiveDateField(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setActiveDateField(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [activeDateField]);

  // Fetch Item Details
  useEffect(() => {
    async function loadItem() {
      setLoading(true);
      setError(null);
      setStartDate('');
      setEndDate('');
      setAvailabilityByMonth({});
      try {
        const data = await apiRequest(`/items/${itemId}`);
        setItem(data);
      } catch (err) {
        setError(toFriendlyErrorMessage(err, 'Could not load item details. Please try again.'));
      } finally {
        setLoading(false);
      }
    }

    if (itemId) {
      loadItem();
    }
  }, [itemId]);

  // Fetch Calendar Availability for both visible months
  const loadAvailability = useCallback(async () => {
    if (!itemId) return;
    const rightMonth = addMonthsToMonthStr(baseMonth, 1);
    const monthsToFetch = [baseMonth];
    if (rightMonth <= maxMonthStr) {
      monthsToFetch.push(rightMonth);
    }

    setCalendarLoading(true);
    try {
      const results = await Promise.all(
        monthsToFetch.map((m) =>
          apiRequest(`/items/${itemId}/availability?month=${m}`)
            .then((res) => ({ month: m, days: res.days || [] }))
            .catch(() => ({ month: m, days: [] })),
        ),
      );
      setAvailabilityByMonth((prev) => {
        const next = { ...prev };
        for (const r of results) {
          next[r.month] = r.days;
        }
        return next;
      });
    } finally {
      setCalendarLoading(false);
    }
  }, [itemId, baseMonth, maxMonthStr]);

  useEffect(() => {
    loadAvailability();
  }, [loadAvailability]);

  // Navigate Calendar Month
  const handleMonthChange = (offset) => {
    const nextBase = addMonthsToMonthStr(baseMonth, offset);
    if (nextBase >= currentMonthStr && nextBase <= maxBaseMonth) {
      setBaseMonth(nextBase);
    }
  };

  if (loading) {
    return <DetailPageSkeleton />;
  }

  if (error || !item) {
    return (
      <div className="p-4 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to items</span>
        </button>
        <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs">
          {error || 'Item not found or you do not have permission to view it.'}
        </div>
      </div>
    );
  }

  const isDataSensitive = BUSINESS_CONFIG.DATA_SENSITIVE_CATEGORIES.includes(item.category);
  const photos = item.photos || [];
  const currentUserId = user?._id || user?.id;
  const ownerIdStr = typeof item.ownerId === 'object' ? item.ownerId?._id : item.ownerId;
  const isOwner = Boolean(
    currentUserId && ownerIdStr && currentUserId.toString() === ownerIdStr.toString(),
  );

  const totalDays = startDate && endDate ? getDaysCountInclusive(startDate, endDate) : 0;
  const rentTotalPaise = totalDays > 0 ? item.rentPerDayPaise * totalDays : 0;
  const totalPayablePaise = totalDays > 0 ? rentTotalPaise + item.depositPaise : 0;

  const isSelectionValid = (() => {
    if (!startDate || !endDate || endDate < startDate) return false;
    if (totalDays < item.minDays || totalDays > item.maxDays) return false;
    const todayIST = getTodayISTString();
    const dayStatusMap = new Map();
    for (const days of Object.values(availabilityByMonth || {})) {
      for (const d of days || []) {
        dayStatusMap.set(d.day, d.status);
      }
    }
    return enumerateDateStrings(startDate, endDate).every(
      (d) => d >= todayIST && dayStatusMap.get(d) !== 'taken',
    );
  })();

  const handleRequestBorrowClick = async () => {
    if (!isSelectionValid || validatingBooking) return;
    setReservationError(null);
    setValidatingBooking(true);
    try {
      const startMonth = startDate.slice(0, 7);
      const endMonth = endDate.slice(0, 7);
      const months = startMonth === endMonth ? [startMonth] : [startMonth, endMonth];
      const freshResults = await Promise.all(
        months.map((m) =>
          apiRequest(`/items/${item._id}/availability?month=${m}`).then((res) => ({
            month: m,
            days: res.days || [],
          })),
        ),
      );
      setAvailabilityByMonth((prev) => {
        const next = { ...prev };
        for (const r of freshResults) next[r.month] = r.days;
        return next;
      });
      const freshMap = new Map();
      for (const r of freshResults) {
        for (const d of r.days) freshMap.set(d.day, d.status);
      }
      const hasTaken = enumerateDateStrings(startDate, endDate).some(
        (d) => freshMap.get(d) === 'taken',
      );
      if (hasTaken) {
        setReservationError(
          'Some of your selected dates were just booked. Please select different dates.',
        );
        return;
      }
      onRequestBooking?.(item._id, { startDate, endDate });
    } catch (err) {
      setReservationError(
        toFriendlyErrorMessage(err, 'Could not verify availability. Please try again.'),
      );
    } finally {
      setValidatingBooking(false);
    }
  };

  const handleBlockDates = async (dates) => {
    setAvailabilitySaving(true);
    setAvailabilityError(null);
    try {
      await apiRequest(`/items/${item._id}/availability/block`, {
        method: 'POST',
        body: JSON.stringify({ dates }),
      });
      await loadAvailability();
      return true;
    } catch (err) {
      setAvailabilityError(toFriendlyErrorMessage(err, 'Could not block selected dates.'));
      return false;
    } finally {
      setAvailabilitySaving(false);
    }
  };

  const handleUnblockDates = async (dates) => {
    setAvailabilitySaving(true);
    setAvailabilityError(null);
    try {
      await apiRequest(`/items/${item._id}/availability/unblock`, {
        method: 'POST',
        body: JSON.stringify({ dates }),
      });
      await loadAvailability();
      return true;
    } catch (err) {
      setAvailabilityError(toFriendlyErrorMessage(err, 'Could not unblock selected dates.'));
      return false;
    } finally {
      setAvailabilitySaving(false);
    }
  };

  const handleTogglePause = async () => {
    setOwnerActionLoading(true);
    setOwnerActionError(null);
    const nextStatus = item.status === 'paused' ? 'active' : 'paused';
    try {
      const updated = await apiRequest(`/items/${item._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setItem((prev) => ({ ...prev, status: updated.status }));
    } catch (err) {
      setOwnerActionError(toFriendlyErrorMessage(err, 'Could not update listing status.'));
    } finally {
      setOwnerActionLoading(false);
    }
  };

  const handleDeleteItem = async () => {
    setOwnerActionLoading(true);
    setOwnerActionError(null);
    try {
      await apiRequest(`/items/${item._id}`, { method: 'DELETE' });
      if (onDeleted) {
        onDeleted();
      } else if (onBack) {
        onBack();
      }
    } catch (err) {
      setOwnerActionError(toFriendlyErrorMessage(err, 'Could not remove this listing.'));
      setConfirmDelete(false);
    } finally {
      setOwnerActionLoading(false);
    }
  };

  return (
    <div className="space-y-8 pb-36 lg:pb-20">
      {/* Schema.org Product JSON-LD for rich product search snippets */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: item.title,
            description: item.description,
            image: photos,
            category: item.category,
            offers: {
              '@type': 'Offer',
              price: (item.rentPerDayPaise / 100).toFixed(2),
              priceCurrency: 'INR',
              availability: item.isAvailable
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            },
          }),
        }}
      />

      {/* Top Navigation & Report */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-neutral-600 hover:text-black transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to items</span>
        </button>
        {!isOwner && (
          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-400 hover:text-black transition"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report item</span>
          </button>
        )}
      </div>

      {/* Main 2-Column Product Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Photos & Details (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Photo Carousel & Gallery */}
          <div className="space-y-3">
            <div className="relative aspect-[4/3] w-full bg-neutral-100 rounded-3xl overflow-hidden border border-neutral-200 shadow-xs">
              {photos.length > 0 ? (
                <img
                  src={photos[activePhotoIdx]}
                  alt={item.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-neutral-400 text-sm font-medium">
                  No photo available
                </div>
              )}

              {/* Condition tag */}
              <div className="absolute top-4 left-4">
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-black text-white shadow-sm">
                  {item.condition.replace('_', ' ')}
                </span>
              </div>

              {/* Distance Band (Rule 8) */}
              {item.distanceBand && (
                <div className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-xs px-3.5 py-1.5 rounded-full text-xs font-bold text-black flex items-center gap-1.5 shadow-sm border border-neutral-200">
                  <MapPin className="w-3.5 h-3.5 text-black" />
                  <span>{item.distanceBand}</span>
                </div>
              )}
            </div>

            {/* Thumbnails */}
            {photos.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
                {photos.map((photoUrl, idx) => (
                  <button
                    key={photoUrl}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`relative w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition ${
                      activePhotoIdx === idx
                        ? 'border-black ring-2 ring-black/20'
                        : 'border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Title & Rating */}
          <div className="space-y-2">
            <div className="flex items-start justify-between gap-4">
              <h1 className="text-2xl sm:text-3xl font-heading font-black text-black tracking-tight leading-snug">
                {item.title}
              </h1>
              {item.ratingCount > 0 && (
                <div className="flex items-center gap-1.5 text-xs font-bold text-black bg-neutral-100 px-3 py-1 rounded-full shrink-0">
                  <Star className="w-3.5 h-3.5 fill-black text-black" />
                  <span>{item.ratingAvg?.toFixed(1)}</span>
                  <span className="text-neutral-400 font-normal">({item.ratingCount})</span>
                </div>
              )}
            </div>
            <p className="text-sm text-neutral-600 leading-relaxed whitespace-pre-line">
              {item.description}
            </p>
          </div>

          {/* Data Sensitive Category Warning (Rule 6) */}
          {isDataSensitive && (
            <div className="p-4 bg-neutral-50 border border-neutral-200 rounded-2xl flex items-start gap-3 text-neutral-900 text-xs">
              <AlertTriangle className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block text-black">Data Privacy Advisory</span>
                <span className="text-neutral-600 mt-0.5 block">
                  This electronic device may hold personal data. Please ensure any personal accounts
                  and passwords are reset before borrowing and returning.
                </span>
              </div>
            </div>
          )}

          {/* Lender Profile Card */}
          {item.ownerId && (
            <div className="p-5 bg-white border border-neutral-200 rounded-3xl shadow-xs flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <img
                  src={item.ownerId.photoUrl || 'https://placehold.co/100x100?text=User'}
                  alt={item.ownerId.name}
                  className="w-12 h-12 rounded-full object-cover border border-neutral-200"
                />
                <div>
                  <div className="font-bold text-sm text-black">{item.ownerId.name}</div>
                  <div className="text-xs text-neutral-500">Verified Lender</div>
                </div>
              </div>
              <TrustBadge
                trustScore={item.ownerId.trustScore ?? 50}
                ratingAvg={item.ownerId.ratingAvg ?? 0}
                ratingCount={item.ownerId.ratingCount ?? 0}
                size="sm"
              />
            </div>
          )}

          {/* Airbnb-Inspired Two-Month Availability Calendar */}
          <AvailabilityCalendar
            baseMonth={baseMonth}
            minMonth={currentMonthStr}
            maxBaseMonth={maxBaseMonth}
            availabilityByMonth={availabilityByMonth}
            loading={calendarLoading}
            startDate={startDate}
            endDate={endDate}
            minDays={item.minDays}
            maxDays={item.maxDays}
            onSelectRange={(newStart, newEnd) => {
              setStartDate(newStart);
              setEndDate(newEnd);
            }}
            onMonthChange={handleMonthChange}
          />
        </div>

        {/* Right Column: Sticky Reservation Card (5 cols) */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-24 lg:self-start bg-white border border-neutral-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
              <div>
                <span className="text-xs text-neutral-500 font-bold">Daily rate</span>
                <div className="text-3xl font-heading font-black text-black">
                  {formatPaise(item.rentPerDayPaise)}
                  <span className="text-sm font-normal text-neutral-500"> / day</span>
                </div>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-400 text-black shadow-xs">
                Demo money
              </span>
            </div>

            {/* Interactive Start Date & Return Date Selector */}
            <div ref={datePickerRef} className="relative">
              <div className="border border-neutral-200 rounded-2xl overflow-hidden text-xs">
                <div className="grid grid-cols-2 divide-x divide-neutral-200">
                  <button
                    type="button"
                    onClick={() => {
                      setReservationError(null);
                      setActiveDateField((prev) => (prev === 'start' ? null : 'start'));
                    }}
                    aria-expanded={activeDateField === 'start'}
                    className={`p-3 text-left transition hover:bg-neutral-50 ${
                      activeDateField === 'start'
                        ? 'bg-neutral-50 ring-2 ring-inset ring-black'
                        : ''
                    }`}
                  >
                    <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      <span>Start Date</span>
                      <Calendar className="w-3 h-3 text-neutral-400" />
                    </span>
                    <span
                      className={`block font-bold mt-0.5 truncate ${
                        startDate ? 'text-black' : 'text-neutral-400'
                      }`}
                    >
                      {formatDisplayDate(startDate)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setReservationError(null);
                      setActiveDateField((prev) => (prev === 'end' ? null : 'end'));
                    }}
                    aria-expanded={activeDateField === 'end'}
                    className={`p-3 text-left transition hover:bg-neutral-50 ${
                      activeDateField === 'end' ? 'bg-neutral-50 ring-2 ring-inset ring-black' : ''
                    }`}
                  >
                    <span className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      <span>Return Date</span>
                      <Calendar className="w-3 h-3 text-neutral-400" />
                    </span>
                    <span
                      className={`block font-bold mt-0.5 truncate ${
                        endDate ? 'text-black' : 'text-neutral-400'
                      }`}
                    >
                      {formatDisplayDate(endDate)}
                    </span>
                  </button>
                </div>

                {startDate && endDate && (
                  <div className="px-3 py-2 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between">
                    <span className="text-neutral-600 font-medium">Total duration</span>
                    <div className="flex items-center gap-3">
                      <span className="font-bold text-black">{totalDays} days</span>
                      <button
                        type="button"
                        onClick={() => {
                          setStartDate('');
                          setEndDate('');
                          setReservationError(null);
                        }}
                        className="text-[11px] font-bold text-neutral-500 hover:text-black underline"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop Floating Airbnb-Style Two-Month Calendar Popover */}
              {activeDateField && (
                <div className="hidden md:block absolute right-0 -top-4 z-40 w-[660px] max-w-[calc(100vw-2rem)] bg-white border border-neutral-200 rounded-3xl shadow-2xl p-6 space-y-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-xl font-heading font-bold text-black">
                        {totalDays > 0
                          ? `${totalDays} ${totalDays === 1 ? 'day' : 'days'}`
                          : 'Select dates'}
                      </h3>
                      <p className="text-xs text-neutral-500 mt-0.5">
                        {startDate && endDate
                          ? `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`
                          : `Add your borrowing dates (${item.minDays}–${item.maxDays} days)`}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 border border-neutral-300 rounded-xl overflow-hidden w-[290px] shrink-0 text-xs">
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveDateField('start')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setActiveDateField('start');
                        }}
                        className={`p-2.5 cursor-pointer flex items-center justify-between gap-1 ${
                          activeDateField === 'start'
                            ? 'ring-2 ring-inset ring-black rounded-xl bg-white'
                            : 'hover:bg-neutral-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-[9px] font-extrabold uppercase tracking-wider text-neutral-600">
                            Start Date
                          </span>
                          <span
                            className={`block font-semibold truncate ${
                              startDate ? 'text-black' : 'text-neutral-400'
                            }`}
                          >
                            {startDate ? formatDisplayDate(startDate) : 'Add date'}
                          </span>
                        </div>
                        {startDate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setStartDate('');
                              setEndDate('');
                              setActiveDateField('start');
                            }}
                            aria-label="Clear start date"
                            className="p-0.5 rounded-full hover:bg-neutral-200 text-neutral-500 hover:text-black shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setActiveDateField('end')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') setActiveDateField('end');
                        }}
                        className={`p-2.5 cursor-pointer flex items-center justify-between gap-1 border-l border-neutral-200 ${
                          activeDateField === 'end'
                            ? 'ring-2 ring-inset ring-black rounded-xl bg-white'
                            : 'hover:bg-neutral-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block text-[9px] font-extrabold uppercase tracking-wider text-neutral-600">
                            Return Date
                          </span>
                          <span
                            className={`block font-semibold truncate ${
                              endDate ? 'text-black' : 'text-neutral-400'
                            }`}
                          >
                            {endDate ? formatDisplayDate(endDate) : 'Add date'}
                          </span>
                        </div>
                        {endDate && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEndDate('');
                              setActiveDateField('end');
                            }}
                            aria-label="Clear return date"
                            className="p-0.5 rounded-full hover:bg-neutral-200 text-neutral-500 hover:text-black shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <AvailabilityCalendar
                    baseMonth={baseMonth}
                    minMonth={currentMonthStr}
                    maxBaseMonth={maxBaseMonth}
                    availabilityByMonth={availabilityByMonth}
                    loading={calendarLoading}
                    startDate={startDate}
                    endDate={endDate}
                    minDays={item.minDays}
                    maxDays={item.maxDays}
                    selectionMode={activeDateField}
                    showLegend={false}
                    embedded
                    onSelectRange={(newStart, newEnd) => {
                      setStartDate(newStart);
                      setEndDate(newEnd);
                      setReservationError(null);
                      if (activeDateField === 'start' && newStart && !newEnd) {
                        setActiveDateField('end');
                      }
                    }}
                    onMonthChange={handleMonthChange}
                  />

                  <div className="flex items-center justify-end gap-4 pt-1">
                    {(startDate || endDate) && (
                      <button
                        type="button"
                        onClick={() => {
                          setStartDate('');
                          setEndDate('');
                          setReservationError(null);
                          setActiveDateField('start');
                        }}
                        className="text-xs font-bold text-black underline hover:text-neutral-600 transition"
                      >
                        Clear dates
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActiveDateField(null)}
                      className="px-5 py-2.5 rounded-lg bg-black hover:bg-neutral-800 text-white text-xs font-bold transition"
                    >
                      Close
                    </button>
                  </div>
                </div>
              )}

              {/* Mobile Full-Width Bottom-Sheet Calendar */}
              {activeDateField && (
                <div className="fixed inset-0 z-50 md:hidden flex items-end bg-black/50">
                  <div className="w-full bg-white rounded-t-3xl p-4 max-h-[85vh] overflow-y-auto space-y-3 shadow-2xl">
                    <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
                      <span className="text-sm font-bold text-black">
                        {activeDateField === 'start' ? 'Select Start Date' : 'Select Return Date'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveDateField(null)}
                        aria-label="Cancel"
                        className="p-1.5 rounded-full hover:bg-neutral-100"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <AvailabilityCalendar
                      baseMonth={baseMonth}
                      minMonth={currentMonthStr}
                      maxBaseMonth={maxBaseMonth}
                      availabilityByMonth={availabilityByMonth}
                      loading={calendarLoading}
                      startDate={startDate}
                      endDate={endDate}
                      minDays={item.minDays}
                      maxDays={item.maxDays}
                      singleMonth
                      selectionMode={activeDateField}
                      showLegend={false}
                      onSelectRange={(newStart, newEnd) => {
                        setStartDate(newStart);
                        setEndDate(newEnd);
                        setReservationError(null);
                        if (activeDateField === 'start' && newStart && !newEnd) {
                          setActiveDateField('end');
                        }
                      }}
                      onMonthChange={handleMonthChange}
                    />
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveDateField(null)}
                        className="flex-1 py-3 rounded-full border border-neutral-300 text-xs font-bold text-neutral-700"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveDateField(null)}
                        className="flex-1 py-3 rounded-full bg-black text-white text-xs font-bold"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 text-sm">
              {totalDays > 0 && (
                <div className="flex items-center justify-between text-neutral-600">
                  <span>
                    {formatPaise(item.rentPerDayPaise)} × {totalDays} days
                  </span>
                  <span className="font-bold text-black">{formatPaise(rentTotalPaise)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-neutral-600">
                <span>Refundable security deposit</span>
                <span className="font-bold text-black">{formatPaise(item.depositPaise)}</span>
              </div>

              {totalDays > 0 && (
                <div className="pt-2.5 border-t border-neutral-100 flex items-center justify-between text-black">
                  <span className="font-bold">Total payable</span>
                  <span className="text-base font-heading font-black">
                    {formatPaise(totalPayablePaise)}
                  </span>
                </div>
              )}

              {item.lateFeePerDayPaise > 0 && (
                <div className="flex items-center justify-between text-neutral-600 text-xs">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-neutral-400" />
                    <span>Overdue late fee</span>
                  </span>
                  <span className="font-medium text-black">
                    {formatPaise(item.lateFeePerDayPaise)} / day
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-neutral-600 text-xs">
                <span>Allowed duration</span>
                <span className="font-medium text-black">
                  {item.minDays} to {item.maxDays} days
                </span>
              </div>
            </div>

            {isOwner ? (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500 font-medium">Listing status</span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-bold capitalize ${
                      item.status === 'active'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : item.status === 'paused'
                          ? 'bg-amber-50 text-amber-800 border border-amber-200'
                          : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                    }`}
                  >
                    {item.status?.replace('_', ' ') || 'active'}
                  </span>
                </div>

                {ownerActionError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
                    {ownerActionError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={ownerActionLoading}
                  onClick={() => onEditItem?.(item._id)}
                  className="w-full py-3.5 bg-black hover:bg-neutral-800 text-white text-sm font-bold rounded-full transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Pencil className="w-4 h-4" />
                  <span>Edit item</span>
                </button>

                <button
                  type="button"
                  disabled={ownerActionLoading}
                  onClick={() => {
                    setAvailabilityError(null);
                    setShowManageAvailability(true);
                  }}
                  className="w-full py-3 bg-white border border-neutral-300 hover:border-black text-black text-xs font-bold rounded-full transition flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CalendarOff className="w-4 h-4" />
                  <span>Manage Availability</span>
                </button>

                {['active', 'paused'].includes(item.status) && (
                  <button
                    type="button"
                    disabled={ownerActionLoading}
                    onClick={handleTogglePause}
                    className="w-full py-3 bg-white border border-neutral-300 hover:border-black text-black text-xs font-bold rounded-full transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {item.status === 'paused' ? (
                      <>
                        <PlayCircle className="w-4 h-4" />
                        <span>Resume listing</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-4 h-4" />
                        <span>Pause listing</span>
                      </>
                    )}
                  </button>
                )}

                {!confirmDelete ? (
                  <button
                    type="button"
                    disabled={ownerActionLoading}
                    onClick={() => setConfirmDelete(true)}
                    className="w-full py-3 bg-white border border-red-200 hover:bg-red-50 text-red-700 text-xs font-bold rounded-full transition flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Remove item</span>
                  </button>
                ) : (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-2xl space-y-2.5">
                    <p className="text-xs text-red-800 font-semibold">
                      Remove this listing permanently? This cannot be undone.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={ownerActionLoading}
                        onClick={handleDeleteItem}
                        className="flex-1 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-full transition disabled:opacity-50"
                      >
                        {ownerActionLoading ? 'Removing...' : 'Yes, remove'}
                      </button>
                      <button
                        type="button"
                        disabled={ownerActionLoading}
                        onClick={() => setConfirmDelete(false)}
                        className="flex-1 py-2 bg-white border border-neutral-200 hover:bg-neutral-50 text-neutral-700 text-xs font-bold rounded-full transition"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                {reservationError && (
                  <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
                    {reservationError}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!isSelectionValid || validatingBooking}
                  onClick={handleRequestBorrowClick}
                  className="w-full py-4 bg-black hover:bg-neutral-800 active:bg-neutral-900 text-white text-sm font-bold rounded-full transition shadow-xs flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {validatingBooking
                    ? 'Checking availability...'
                    : isSelectionValid
                      ? 'Request to borrow selected dates'
                      : 'Select start & return dates'}
                </button>
              </div>
            )}

            <div className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100 space-y-2 text-xs text-neutral-600">
              <div className="font-bold text-black">BorrowLoop Guarantee</div>
              <p className="leading-relaxed">
                Security deposit is locked in escrow and automatically refunded upon verified
                return. Free cancellation up to 6 hours before handover.
              </p>
            </div>

            {/* Item Sidebar Ad */}
            <AdSlot placement="item_sidebar" currentScreen="item-detail" />
          </div>
        </div>
      </div>

      {/* Mobile Compact Fixed Bottom Reservation Bar */}
      {!isOwner && (
        <div className="lg:hidden fixed bottom-[60px] md:bottom-0 left-0 right-0 z-30 bg-white border-t border-neutral-200 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowMobileSummary(true)}
            className="text-left min-w-0 flex-1"
          >
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-heading font-black text-black">
                {totalDays > 0 ? formatPaise(totalPayablePaise) : formatPaise(item.rentPerDayPaise)}
              </span>
              <span className="text-xs text-neutral-500">
                {totalDays > 0 ? `total (${totalDays}d)` : '/ day'}
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Demo money
              </span>
            </div>
            <div className="text-[11px] font-semibold text-neutral-600 underline truncate">
              {startDate && endDate
                ? `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`
                : 'Tap to select dates & view details'}
            </div>
          </button>

          <button
            type="button"
            disabled={validatingBooking}
            onClick={() => {
              if (!isSelectionValid) {
                setActiveDateField('start');
              } else {
                handleRequestBorrowClick();
              }
            }}
            className="px-5 py-3 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold shrink-0 transition disabled:opacity-50"
          >
            {validatingBooking
              ? 'Checking...'
              : isSelectionValid
                ? 'Request to borrow'
                : 'Check dates'}
          </button>
        </div>
      )}

      {/* Mobile Full Reservation Summary Sheet */}
      {!isOwner && showMobileSummary && (
        <div className="fixed inset-0 z-50 lg:hidden flex items-end bg-black/50">
          <div className="w-full bg-white rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <span className="text-sm font-bold text-black">Reservation Summary</span>
              <button
                type="button"
                onClick={() => setShowMobileSummary(false)}
                aria-label="Close summary"
                className="p-1.5 rounded-full hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs text-neutral-500 font-bold">Daily rate</span>
                <div className="text-2xl font-heading font-black text-black">
                  {formatPaise(item.rentPerDayPaise)}
                  <span className="text-xs font-normal text-neutral-500"> / day</span>
                </div>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-400 text-black">
                Demo money
              </span>
            </div>

            <div className="grid grid-cols-2 border border-neutral-200 rounded-2xl overflow-hidden text-xs divide-x divide-neutral-200">
              <button
                type="button"
                onClick={() => {
                  setShowMobileSummary(false);
                  setActiveDateField('start');
                }}
                className="p-3 text-left"
              >
                <span className="block text-[10px] font-bold uppercase text-neutral-400">
                  Start Date
                </span>
                <span className="block font-bold text-black mt-0.5">
                  {formatDisplayDate(startDate)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMobileSummary(false);
                  setActiveDateField('end');
                }}
                className="p-3 text-left"
              >
                <span className="block text-[10px] font-bold uppercase text-neutral-400">
                  Return Date
                </span>
                <span className="block font-bold text-black mt-0.5">
                  {formatDisplayDate(endDate)}
                </span>
              </button>
            </div>

            <div className="space-y-2 text-sm">
              {totalDays > 0 && (
                <div className="flex items-center justify-between text-neutral-600">
                  <span>
                    {formatPaise(item.rentPerDayPaise)} × {totalDays} days
                  </span>
                  <span className="font-bold text-black">{formatPaise(rentTotalPaise)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-neutral-600">
                <span>Refundable security deposit</span>
                <span className="font-bold text-black">{formatPaise(item.depositPaise)}</span>
              </div>
              {totalDays > 0 && (
                <div className="pt-2 border-t border-neutral-100 flex items-center justify-between font-bold text-black">
                  <span>Total payable</span>
                  <span>{formatPaise(totalPayablePaise)}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!isSelectionValid || validatingBooking}
              onClick={() => {
                setShowMobileSummary(false);
                handleRequestBorrowClick();
              }}
              className="w-full py-3.5 bg-black text-white text-sm font-bold rounded-full disabled:opacity-40"
            >
              {isSelectionValid
                ? 'Request to borrow selected dates'
                : 'Select start & return dates'}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Compact Fixed Bottom Reservation Bar */}
      {!isOwner && (
        <div className="lg:hidden fixed bottom-[60px] md:bottom-0 left-0 right-0 z-30 bg-white border-t border-neutral-200 px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setShowMobileSummary(true)}
            className="text-left min-w-0 flex-1"
          >
            <div className="flex items-baseline gap-1.5">
              <span className="text-base font-heading font-black text-black">
                {totalDays > 0 ? formatPaise(totalPayablePaise) : formatPaise(item.rentPerDayPaise)}
              </span>
              <span className="text-xs text-neutral-500">
                {totalDays > 0 ? `total (${totalDays}d)` : '/ day'}
              </span>
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Demo money
              </span>
            </div>
            <div className="text-[11px] font-semibold text-neutral-600 underline truncate">
              {startDate && endDate
                ? `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`
                : 'Tap to select dates & view details'}
            </div>
          </button>

          <button
            type="button"
            disabled={validatingBooking}
            onClick={() => {
              if (!isSelectionValid) {
                setActiveDateField('start');
              } else {
                handleRequestBorrowClick();
              }
            }}
            className="px-5 py-3 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold shrink-0 transition disabled:opacity-50"
          >
            {validatingBooking
              ? 'Checking...'
              : isSelectionValid
                ? 'Request to borrow'
                : 'Check dates'}
          </button>
        </div>
      )}

      {/* Mobile Full Reservation Summary Sheet */}
      {!isOwner && showMobileSummary && (
        <div className="fixed inset-0 z-50 lg:hidden flex items-end bg-black/50">
          <div className="w-full bg-white rounded-t-3xl p-5 max-h-[85vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <span className="text-sm font-bold text-black">Reservation Summary</span>
              <button
                type="button"
                onClick={() => setShowMobileSummary(false)}
                aria-label="Close summary"
                className="p-1.5 rounded-full hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs text-neutral-500 font-bold">Daily rate</span>
                <div className="text-2xl font-heading font-black text-black">
                  {formatPaise(item.rentPerDayPaise)}
                  <span className="text-xs font-normal text-neutral-500"> / day</span>
                </div>
              </div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-400 text-black">
                Demo money
              </span>
            </div>

            <div className="grid grid-cols-2 border border-neutral-200 rounded-2xl overflow-hidden text-xs divide-x divide-neutral-200">
              <button
                type="button"
                onClick={() => {
                  setShowMobileSummary(false);
                  setActiveDateField('start');
                }}
                className="p-3 text-left"
              >
                <span className="block text-[10px] font-bold uppercase text-neutral-400">
                  Start Date
                </span>
                <span className="block font-bold text-black mt-0.5">
                  {formatDisplayDate(startDate)}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowMobileSummary(false);
                  setActiveDateField('end');
                }}
                className="p-3 text-left"
              >
                <span className="block text-[10px] font-bold uppercase text-neutral-400">
                  Return Date
                </span>
                <span className="block font-bold text-black mt-0.5">
                  {formatDisplayDate(endDate)}
                </span>
              </button>
            </div>

            <div className="space-y-2 text-sm">
              {totalDays > 0 && (
                <div className="flex items-center justify-between text-neutral-600">
                  <span>
                    {formatPaise(item.rentPerDayPaise)} × {totalDays} days
                  </span>
                  <span className="font-bold text-black">{formatPaise(rentTotalPaise)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-neutral-600">
                <span>Refundable security deposit</span>
                <span className="font-bold text-black">{formatPaise(item.depositPaise)}</span>
              </div>
              {totalDays > 0 && (
                <div className="pt-2 border-t border-neutral-100 flex items-center justify-between font-bold text-black">
                  <span>Total payable</span>
                  <span>{formatPaise(totalPayablePaise)}</span>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!isSelectionValid || validatingBooking}
              onClick={() => {
                setShowMobileSummary(false);
                handleRequestBorrowClick();
              }}
              className="w-full py-3.5 bg-black text-white text-sm font-bold rounded-full disabled:opacity-40"
            >
              {isSelectionValid
                ? 'Request to borrow selected dates'
                : 'Select start & return dates'}
            </button>
          </div>
        </div>
      )}

      {/* Owner Manage Availability Modal */}
      {isOwner && showManageAvailability && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white rounded-3xl border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-neutral-100">
              <div>
                <h2 className="text-base font-heading font-bold text-black">Manage Availability</h2>
                <p className="text-xs text-neutral-500">Block or unblock dates for {item.title}.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageAvailability(false)}
                aria-label="Close availability manager"
                className="p-1.5 rounded-full hover:bg-neutral-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ManageAvailabilityPanel
              mode="live"
              availabilityByMonth={availabilityByMonth}
              baseMonth={baseMonth}
              onMonthChange={handleMonthChange}
              onBlockDates={handleBlockDates}
              onUnblockDates={handleUnblockDates}
              saving={availabilitySaving}
              error={availabilityError}
            />
          </div>
        </div>
      )}

      {/* Report Item Modal */}
      <ReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        targetType="item"
        targetId={item._id}
        targetTitle={item.title}
      />
    </div>
  );
}

export default ItemDetailScreen;
