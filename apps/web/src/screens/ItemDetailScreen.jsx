import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  AlertTriangle,
  Shield,
  ShieldCheck,
  Flag,
  Pencil,
  PauseCircle,
  PlayCircle,
  Trash2,
  CalendarOff,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import { formatPaise, BUSINESS_CONFIG } from '@borrowloop/shared';
import { useAuth } from '../context/AuthContext.jsx';
import ReportModal from '../components/ReportModal.jsx';
import AdSlot from '../components/AdSlot.jsx';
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

function formatCurrencyClean(paise) {
  return formatPaise(paise).replace(/\.00$/, '');
}

function getInitials(name) {
  if (!name || typeof name !== 'string') return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function ItemDetailSkeleton() {
  return (
    <div className="min-h-screen bg-[var(--bg)] pb-[calc(156px+env(safe-area-inset-bottom))]">
      <div className="max-w-[480px] mx-auto">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="w-11 h-11 rounded-full bg-[var(--placeholder)] animate-pulse" />
          <div className="w-28 h-5 rounded bg-[var(--placeholder)] animate-pulse" />
          <div className="w-11 h-11 rounded-full bg-[var(--placeholder)] animate-pulse" />
        </div>
        <div className="mx-4 h-[270px] rounded-[20px] bg-[var(--placeholder)] animate-pulse" />
        <div className="px-5 pt-5 space-y-2.5">
          <div className="h-8 w-3/4 rounded-lg bg-[var(--placeholder)] animate-pulse" />
          <div className="h-4 w-full rounded bg-[var(--placeholder)] animate-pulse" />
          <div className="h-4 w-5/6 rounded bg-[var(--placeholder)] animate-pulse" />
        </div>
        <div className="mx-4 mt-4 h-[68px] rounded-[16px] bg-[var(--placeholder)] animate-pulse" />
        <div className="mx-4 mt-4 h-[320px] rounded-[20px] bg-[var(--placeholder)] animate-pulse" />
      </div>
    </div>
  );
}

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
  const [imageError, setImageError] = useState(false);
  const [ownerAvatarError, setOwnerAvatarError] = useState(false);

  // Active Photo Carousel index
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  // Availability Calendar State (IST)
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
  const [reservationError, setReservationError] = useState(null);
  const [validatingBooking, setValidatingBooking] = useState(false);
  const datePickerRef = useRef(null);
  const bookingCardRef = useRef(null);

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
      setImageError(false);
      setOwnerAvatarError(false);
      setActivePhotoIdx(0);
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

  // Fetch Calendar Availability for visible months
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

  const handleMonthChange = (offset) => {
    setBaseMonth((prev) => {
      const next = addMonthsToMonthStr(prev, offset);
      if (next < currentMonthStr) return currentMonthStr;
      if (next > maxBaseMonth) return maxBaseMonth;
      return next;
    });
  };

  if (loading) {
    return <ItemDetailSkeleton />;
  }

  if (error || !item) {
    return (
      <div className="min-h-screen bg-[var(--bg)] px-4 py-6">
        <div className="max-w-[480px] mx-auto space-y-4">
          <div className="p-4 bg-[var(--surface)] border border-[var(--line)] text-[var(--ink)] rounded-[16px] text-sm">
            {error || 'Item not found or you do not have permission to view it.'}
          </div>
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
  const isUnavailableItem = item.status && item.status !== 'active';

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
    if (!isSelectionValid || validatingBooking || isOwner || isUnavailableItem) return;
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

  const allowedDurationLabel =
    item.minDays === 1 && item.maxDays === 1 ? '1 day' : `${item.minDays}–${item.maxDays} days`;
  const isOwnerVerified = item.ownerId && item.ownerId.status === 'active';
  const showsDemoMoney = item.usesDemoMoney !== false;

  const handleStickyBarAction = () => {
    if (isOwner || isUnavailableItem) return;
    if (!startDate || !endDate) {
      bookingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setActiveDateField('start');
      return;
    }
    if (isSelectionValid) {
      handleRequestBorrowClick();
    } else {
      bookingCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setActiveDateField('start');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] pb-[calc(156px+env(safe-area-inset-bottom))] lg:pb-12">
      {/* Schema.org Product JSON-LD */}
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

      <div className="max-w-[480px] lg:max-w-6xl mx-auto pt-4 lg:pt-8 lg:px-8">
        {/* 1. Top Bar */}
        {!isOwner && (
          <header className="px-4 lg:px-0 pb-2 lg:pb-4 flex items-center justify-end">
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              aria-label="Report item"
              className="w-10 h-10 rounded-lg bg-[var(--surface)] border border-[var(--line-strong)] flex items-center justify-center text-[var(--ink)] hover:bg-[var(--placeholder)] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
            >
              <Flag className="w-[18px] h-[18px]" strokeWidth={2} aria-hidden="true" />
            </button>
          </header>
        )}

        <div className="lg:grid lg:grid-cols-[1.25fr_1fr] lg:gap-8 lg:items-start">
          <div>
            {/* 2. Item Image */}
            <div className="mx-4 lg:mx-0">
              <div className="sharp-image-frame relative h-[270px] lg:h-[420px] w-full rounded-none overflow-hidden bg-[var(--placeholder)]">
                {photos.length > 0 && !imageError ? (
                  <img
                    src={photos[activePhotoIdx]}
                    alt={item.title}
                    onError={() => setImageError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[var(--muted)]">
                    <ImageIcon
                      className="w-10 h-10 opacity-60"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </div>
                )}

                {item.condition === 'new' && (
                  <span className="absolute top-3 left-3 px-3 py-1.5 rounded-lg bg-[var(--ink)] text-[var(--accent)] text-[12px] font-semibold leading-none">
                    New
                  </span>
                )}
              </div>

              {photos.length > 1 && (
                <div className="grid grid-cols-4 gap-2 pt-2">
                  {photos.slice(0, 3).map((photoUrl, idx) => (
                    <button
                      key={`${photoUrl.slice(0, 32)}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActivePhotoIdx(idx);
                        setImageError(false);
                      }}
                      aria-label={`View photo ${idx + 1}`}
                      className={`sharp-image-frame relative aspect-[4/3] w-full rounded-none overflow-hidden border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
                        activePhotoIdx === idx
                          ? 'border-[var(--ink)]'
                          : 'border-[var(--line)] opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={photoUrl} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                  {photos.length > 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        const nextIdx =
                          activePhotoIdx >= 3 ? (activePhotoIdx + 1) % photos.length : 3;
                        setActivePhotoIdx(nextIdx);
                        setImageError(false);
                      }}
                      aria-label={
                        photos.length > 4 ? `View ${photos.length - 3} more photos` : 'View photo 4'
                      }
                      className={`relative aspect-[4/3] w-full overflow-hidden border-2 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
                        activePhotoIdx >= 3
                          ? 'border-[var(--ink)]'
                          : 'border-[var(--line)] opacity-90 hover:opacity-100'
                      }`}
                    >
                      <img src={photos[3]} alt="" className="w-full h-full object-cover" />
                      {photos.length > 4 && (
                        <span className="absolute inset-0 bg-black/55 text-white text-sm font-bold flex items-center justify-center">
                          +{photos.length - 3}
                        </span>
                      )}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* 3. Title Block */}
            <section className="px-5 lg:px-0 pt-5 space-y-2">
              <h1 className="font-heading font-bold text-[30px] leading-[1.1] tracking-tight text-[var(--ink)]">
                {item.title}
              </h1>
              <p className="text-[15px] leading-[1.5] text-[var(--muted)] whitespace-pre-line [overflow-wrap:anywhere]">
                {item.description}
              </p>
            </section>

            {/* Data Sensitive Category Warning */}
            {isDataSensitive && (
              <div className="mx-4 lg:mx-0 mt-4 p-4 bg-[var(--surface)] border border-[var(--line)] rounded-[16px] flex items-start gap-3 text-xs">
                <AlertTriangle
                  className="w-4 h-4 text-[var(--ink)] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold block text-[var(--ink)]">
                    Data Privacy Advisory
                  </span>
                  <span className="text-[var(--muted)] mt-0.5 block">
                    This electronic device may hold personal data. Ensure personal accounts and
                    passwords are reset before borrowing and returning.
                  </span>
                </div>
              </div>
            )}

            {/* 4. Owner Card */}
            {item.ownerId && (
              <section className="mx-4 lg:mx-0 mt-4 bg-[var(--surface)] border border-[var(--line)] rounded-[16px] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.ownerId.photoUrl && !ownerAvatarError ? (
                    <img
                      src={item.ownerId.photoUrl}
                      alt={item.ownerId.name}
                      onError={() => setOwnerAvatarError(true)}
                      className="w-11 h-11 rounded-full object-cover border border-[var(--line)] shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-11 h-11 rounded-full bg-[var(--ink)] text-[var(--accent)] font-semibold text-sm flex items-center justify-center shrink-0"
                    >
                      {getInitials(item.ownerId.name)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[var(--ink)] truncate">
                      {item.ownerId.name}
                    </div>
                    {isOwnerVerified && (
                      <div className="text-[13px] text-[var(--muted)]">Verified Lender</div>
                    )}
                  </div>
                </div>

                <div className="bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[13px] font-semibold px-3 py-2 rounded-full inline-flex items-center gap-1.5 shrink-0">
                  <Shield className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>{item.ownerId.trustScore ?? 50} Trust</span>
                </div>
              </section>
            )}
          </div>

          {/* 5. Booking Card */}
          <div className="lg:sticky lg:top-24 space-y-4">
            <section
              ref={bookingCardRef}
              className="mx-4 lg:mx-0 mt-4 lg:mt-0 bg-[var(--surface)] border border-[var(--line)] rounded-[20px] p-5 flex flex-col gap-4"
            >
              {/* a. Price Row */}
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-1">
                  <span className="font-heading font-bold text-[32px] leading-none text-[var(--ink)]">
                    {formatCurrencyClean(item.rentPerDayPaise)}
                  </span>
                  <span className="text-[15px] text-[var(--muted)]"> / day</span>
                </div>
                {showsDemoMoney && (
                  <span className="bg-[var(--demo-bg)] text-[var(--demo-ink)] text-[12px] font-semibold px-2.5 py-[5px] rounded-full shrink-0">
                    Demo money
                  </span>
                )}
              </div>

              {/* b. Date Fields */}
              <div ref={datePickerRef} className="relative">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setReservationError(null);
                      setActiveDateField((prev) => (prev === 'start' ? null : 'start'));
                    }}
                    aria-expanded={activeDateField === 'start'}
                    className={`min-h-[64px] bg-[var(--bg)] border rounded-[14px] p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
                      activeDateField === 'start'
                        ? 'border-[var(--ink)] ring-1 ring-[var(--ink)]'
                        : 'border-[var(--line-strong)]'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)]">
                      START
                    </span>
                    <span className="block text-[15px] font-medium text-[var(--ink)] mt-1 truncate">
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
                    className={`min-h-[64px] bg-[var(--bg)] border rounded-[14px] p-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
                      activeDateField === 'end'
                        ? 'border-[var(--ink)] ring-1 ring-[var(--ink)]'
                        : 'border-[var(--line-strong)]'
                    }`}
                  >
                    <span className="block text-[11px] font-semibold tracking-[0.06em] uppercase text-[var(--muted)]">
                      RETURN
                    </span>
                    <span className="block text-[15px] font-medium text-[var(--ink)] mt-1 truncate">
                      {formatDisplayDate(endDate)}
                    </span>
                  </button>
                </div>

                {startDate && endDate && (
                  <div className="mt-2 flex items-center justify-between text-xs px-1">
                    <span className="text-[var(--muted)] font-medium">
                      {totalDays} {totalDays === 1 ? 'day' : 'days'} selected
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setStartDate('');
                        setEndDate('');
                        setReservationError(null);
                      }}
                      className="min-h-[44px] px-2 font-semibold text-[var(--ink)] underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                    >
                      Clear dates
                    </button>
                  </div>
                )}

                {/* Existing Date Picker Modal / Sheet */}
                {activeDateField && (
                  <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40">
                    <div className="w-full sm:max-w-[440px] bg-[var(--surface)] rounded-t-3xl sm:rounded-3xl p-4 pb-[calc(16px+env(safe-area-inset-bottom))] sm:pb-4 max-h-[85vh] overflow-y-auto space-y-3 shadow-2xl border border-[var(--line)]">
                      <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
                        <span className="text-sm font-bold text-[var(--ink)]">
                          {activeDateField === 'start' ? 'Select Start Date' : 'Select Return Date'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveDateField(null)}
                          aria-label="Close calendar"
                          className="w-11 h-11 rounded-full hover:bg-[var(--bg)] flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)]"
                        >
                          <X className="w-4 h-4" aria-hidden="true" />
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
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setActiveDateField(null)}
                          className="flex-1 min-h-[44px] py-2.5 rounded-full border border-[var(--line-strong)] text-xs font-bold text-[var(--ink)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveDateField(null)}
                          className="flex-1 min-h-[44px] py-2.5 rounded-full bg-[var(--ink)] text-white text-xs font-bold"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {reservationError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
                  {reservationError}
                </div>
              )}

              {/* c. Cost Rows */}
              <div className="flex flex-col gap-3 text-[15px]">
                {totalDays > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--muted)]">
                      Estimated rent ({totalDays} {totalDays === 1 ? 'day' : 'days'})
                    </span>
                    <span className="font-bold text-[var(--ink)]">
                      {formatCurrencyClean(rentTotalPaise)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--muted)]">Refundable deposit</span>
                  <span className="font-bold text-[var(--ink)]">
                    {formatCurrencyClean(item.depositPaise)}
                  </span>
                </div>

                {item.lateFeePerDayPaise > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--muted)]">Overdue late fee</span>
                    <span className="font-bold text-[var(--ink)]">
                      {formatCurrencyClean(item.lateFeePerDayPaise)} / day
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <span className="text-[var(--muted)]">Allowed duration</span>
                  <span className="font-bold text-[var(--ink)]">{allowedDurationLabel}</span>
                </div>

                {totalDays > 0 && (
                  <div className="pt-2 border-t border-[var(--line)] flex items-center justify-between gap-3">
                    <span className="font-semibold text-[var(--ink)]">Total payable</span>
                    <span className="font-heading font-bold text-[var(--ink)]">
                      {formatCurrencyClean(totalPayablePaise)}
                    </span>
                  </div>
                )}
              </div>

              {/* d. Guarantee Box */}
              <div className="bg-[var(--accent-soft)] rounded-[14px] p-[14px] flex items-start gap-3">
                <ShieldCheck
                  className="w-[22px] h-[22px] text-[var(--accent-ink)] shrink-0 mt-0.5"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <div className="text-[14px] font-semibold text-[var(--accent-ink-strong)]">
                    BorrowLoop Guarantee
                  </div>
                  <p className="text-[13px] leading-[1.5] text-[var(--accent-ink)]">
                    Your deposit is held in escrow and refunded automatically after a verified
                    return. Free cancellation up to 6 hours before handover.
                  </p>
                </div>
              </div>

              {/* Desktop Primary CTA */}
              {!isOwner && (
                <button
                  type="button"
                  disabled={isUnavailableItem || validatingBooking}
                  onClick={handleStickyBarAction}
                  className={`hidden lg:flex items-center justify-center w-full h-[50px] px-7 rounded-xl text-[15px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
                    isUnavailableItem
                      ? 'bg-[var(--line-strong)] text-[var(--muted)] cursor-not-allowed'
                      : 'bg-[var(--ink)] text-white hover:opacity-90'
                  }`}
                >
                  {isUnavailableItem
                    ? 'Unavailable'
                    : validatingBooking
                      ? 'Checking...'
                      : startDate && endDate && isSelectionValid
                        ? 'Request to borrow'
                        : 'Select dates'}
                </button>
              )}

              {/* Owner Management Controls (preserved for owners) */}
              {isOwner && (
                <div className="space-y-2.5 pt-2 border-t border-[var(--line)]">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--muted)] font-medium">Listing status</span>
                    <span className="px-2.5 py-1 rounded-full font-semibold capitalize bg-[var(--bg)] border border-[var(--line)] text-[var(--ink)]">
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
                    className="w-full min-h-[44px] py-2.5 bg-[var(--ink)] text-white text-sm font-semibold rounded-full flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                    <span>Edit item</span>
                  </button>

                  <button
                    type="button"
                    disabled={ownerActionLoading}
                    onClick={() => {
                      setAvailabilityError(null);
                      setShowManageAvailability(true);
                    }}
                    className="w-full min-h-[44px] py-2.5 bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] text-xs font-semibold rounded-full flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <CalendarOff className="w-4 h-4" aria-hidden="true" />
                    <span>Manage Availability</span>
                  </button>

                  {['active', 'paused'].includes(item.status) && (
                    <button
                      type="button"
                      disabled={ownerActionLoading}
                      onClick={handleTogglePause}
                      className="w-full min-h-[44px] py-2.5 bg-[var(--surface)] border border-[var(--line-strong)] text-[var(--ink)] text-xs font-semibold rounded-full flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {item.status === 'paused' ? (
                        <>
                          <PlayCircle className="w-4 h-4" aria-hidden="true" />
                          <span>Resume listing</span>
                        </>
                      ) : (
                        <>
                          <PauseCircle className="w-4 h-4" aria-hidden="true" />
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
                      className="w-full min-h-[44px] py-2.5 bg-[var(--surface)] border border-red-200 text-red-700 text-xs font-semibold rounded-full flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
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
                          className="flex-1 min-h-[44px] py-2 bg-red-600 text-white text-xs font-bold rounded-full disabled:opacity-50"
                        >
                          {ownerActionLoading ? 'Removing...' : 'Yes, remove'}
                        </button>
                        <button
                          type="button"
                          disabled={ownerActionLoading}
                          onClick={() => setConfirmDelete(false)}
                          className="flex-1 min-h-[44px] py-2 bg-white border border-[var(--line-strong)] text-[var(--ink)] text-xs font-bold rounded-full"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            <div className="mx-4 lg:mx-0 mt-4">
              <AdSlot placement="item_sidebar" currentScreen="item-detail" />
            </div>
          </div>
        </div>
      </div>

      {/* 6. Sticky Booking Bar (mobile/tablet) */}
      <div className="fixed lg:hidden left-0 right-0 z-30 bottom-[calc(64px+env(safe-area-inset-bottom))] md:bottom-0 bg-[var(--surface)] border-t border-[var(--line)]">
        <div className="max-w-[480px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="block text-[12px] text-[var(--muted)] leading-tight">
              {totalDays > 0 ? `Total (${totalDays} ${totalDays === 1 ? 'day' : 'days'})` : 'From'}
            </span>
            <div className="flex items-baseline gap-1">
              <span className="font-heading font-bold text-[20px] leading-tight text-[var(--ink)]">
                {formatCurrencyClean(totalDays > 0 ? totalPayablePaise : item.rentPerDayPaise)}
              </span>
              {totalDays === 0 && <span className="text-[13px] text-[var(--muted)]"> / day</span>}
            </div>
          </div>

          <button
            type="button"
            disabled={isOwner || isUnavailableItem || validatingBooking}
            onClick={handleStickyBarAction}
            className={`h-[52px] px-7 rounded-[26px] text-[16px] font-semibold shrink-0 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ink)] ${
              isOwner || isUnavailableItem
                ? 'bg-[var(--line-strong)] text-[var(--muted)] cursor-not-allowed'
                : 'bg-[var(--ink)] text-white hover:opacity-90'
            }`}
          >
            {isOwner
              ? 'Your listing'
              : isUnavailableItem
                ? 'Unavailable'
                : validatingBooking
                  ? 'Checking...'
                  : startDate && endDate && isSelectionValid
                    ? 'Request to borrow'
                    : 'Select dates'}
          </button>
        </div>
      </div>

      {/* Owner Manage Availability Modal */}
      {isOwner && showManageAvailability && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-[var(--surface)] rounded-3xl border border-[var(--line)] shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <div>
                <h2 className="text-base font-heading font-bold text-[var(--ink)]">
                  Manage Availability
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Block or unblock dates for {item.title}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowManageAvailability(false)}
                aria-label="Close availability manager"
                className="w-11 h-11 rounded-full hover:bg-[var(--bg)] flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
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
