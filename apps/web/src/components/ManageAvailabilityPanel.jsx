import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, CalendarOff, Lock, X, Check } from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';
import {
  getTodayISTString,
  addMonthsToMonthStr,
  formatMonthTitle,
  formatDisplayDate,
  enumerateDateStrings,
} from './AvailabilityCalendar.jsx';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function buildMonthDays(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = [];
  for (let d = 1; d <= count; d++) {
    days.push(`${monthStr}-${String(d).padStart(2, '0')}`);
  }
  return days;
}

function addDaysStr(dayStr, offset) {
  const [y, m, d] = dayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate(),
  ).padStart(2, '0')}`;
}

/**
 * Interactive availability manager for item owners.
 * Airbnb-inspired compact 1-month calendar for draft pre-blocking and live blocking/unblocking.
 */
export function ManageAvailabilityPanel({
  mode = 'draft', // 'draft' | 'live'
  draftBlockedDates = [],
  onChangeDraftBlockedDates,
  availabilityByMonth = {},
  baseMonth: controlledBaseMonth,
  onMonthChange,
  onBlockDates,
  onUnblockDates,
  saving = false,
  error = null,
}) {
  const todayIST = useMemo(() => getTodayISTString(), []);
  const minMonth = todayIST.slice(0, 7);
  const maxMonth = useMemo(
    () => addMonthsToMonthStr(minMonth, BUSINESS_CONFIG.AVAILABILITY_MAX_MONTHS_AHEAD),
    [minMonth],
  );

  const [internalMonth, setInternalMonth] = useState(minMonth);
  const activeMonth = controlledBaseMonth || internalMonth;

  const [selectionMode, setSelectionMode] = useState('single'); // 'single' | 'range'
  const [rangeStart, setRangeStart] = useState('');
  const [hoverDate, setHoverDate] = useState('');
  const [pendingSelection, setPendingSelection] = useState([]);

  const handleNav = (delta) => {
    if (onMonthChange) {
      onMonthChange(delta);
    } else {
      const next = addMonthsToMonthStr(activeMonth, delta);
      if (next >= minMonth && next <= maxMonth) {
        setInternalMonth(next);
      }
    }
  };

  const draftSet = useMemo(() => new Set(draftBlockedDates), [draftBlockedDates]);
  const pendingSet = useMemo(() => new Set(pendingSelection), [pendingSelection]);

  const liveLockMap = useMemo(() => {
    const map = new Map();
    for (const days of Object.values(availabilityByMonth || {})) {
      for (const d of days || []) {
        map.set(d.day, d.lockType || (d.status === 'taken' ? 'booked' : 'free'));
      }
    }
    return map;
  }, [availabilityByMonth]);

  const hoverRangeSet = useMemo(() => {
    if (selectionMode !== 'range' || !rangeStart || !hoverDate || hoverDate < rangeStart) {
      return new Set();
    }
    return new Set(enumerateDateStrings(rangeStart, hoverDate));
  }, [selectionMode, rangeStart, hoverDate]);

  const handleDayClick = (dayStr) => {
    if (dayStr < todayIST || saving) return;

    if (mode === 'draft') {
      if (selectionMode === 'single') {
        const next = draftSet.has(dayStr)
          ? draftBlockedDates.filter((d) => d !== dayStr)
          : [...draftBlockedDates, dayStr].sort();
        onChangeDraftBlockedDates?.(next);
        return;
      }

      if (!rangeStart || dayStr < rangeStart) {
        setRangeStart(dayStr);
        return;
      }
      const range = enumerateDateStrings(rangeStart, dayStr).filter((d) => d >= todayIST);
      const merged = Array.from(new Set([...draftBlockedDates, ...range])).sort();
      onChangeDraftBlockedDates?.(merged);
      setRangeStart('');
      setHoverDate('');
      return;
    }

    // Live mode (ItemDetailScreen)
    const lockType = liveLockMap.get(dayStr) || 'free';
    if (lockType === 'booked' || lockType === 'past') return;

    if (selectionMode === 'single') {
      setPendingSelection((prev) =>
        prev.includes(dayStr) ? prev.filter((d) => d !== dayStr) : [...prev, dayStr].sort(),
      );
      return;
    }

    if (!rangeStart || dayStr < rangeStart) {
      setRangeStart(dayStr);
      return;
    }
    const range = enumerateDateStrings(rangeStart, dayStr).filter((d) => {
      const lt = liveLockMap.get(d) || 'free';
      return d >= todayIST && lt !== 'booked' && lt !== 'past';
    });
    setPendingSelection((prev) => Array.from(new Set([...prev, ...range])).sort());
    setRangeStart('');
    setHoverDate('');
  };

  const days = useMemo(() => buildMonthDays(activeMonth), [activeMonth]);
  const [y, m] = activeMonth.split('-').map(Number);
  const leadingBlanks = Array.from({ length: new Date(Date.UTC(y, m - 1, 1)).getUTCDay() });

  const pendingHasFree = pendingSelection.some((d) => (liveLockMap.get(d) || 'free') === 'free');
  const pendingHasManual = pendingSelection.some((d) => liveLockMap.get(d) === 'manual');

  const isHighlightedDay = (dayStr) => {
    if (mode === 'draft') {
      return draftSet.has(dayStr) || rangeStart === dayStr || hoverRangeSet.has(dayStr);
    }
    return (
      pendingSet.has(dayStr) ||
      liveLockMap.get(dayStr) === 'manual' ||
      rangeStart === dayStr ||
      hoverRangeSet.has(dayStr)
    );
  };

  return (
    <div className="space-y-4">
      {/* Mode Switch */}
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-neutral-200 p-0.5 bg-neutral-50 text-xs">
          <button
            type="button"
            onClick={() => {
              setSelectionMode('single');
              setRangeStart('');
              setHoverDate('');
            }}
            className={`px-3 py-1 rounded-full font-bold transition ${
              selectionMode === 'single' ? 'bg-black text-white' : 'text-neutral-600'
            }`}
          >
            Single Dates
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectionMode('range');
              setRangeStart('');
              setHoverDate('');
            }}
            className={`px-3 py-1 rounded-full font-bold transition ${
              selectionMode === 'range' ? 'bg-black text-white' : 'text-neutral-600'
            }`}
          >
            Date Range
          </button>
        </div>

        {selectionMode === 'range' && (
          <span className="text-[11px] text-neutral-500 font-medium">
            {rangeStart
              ? `Start: ${formatDisplayDate(rangeStart)} — pick end`
              : 'Click start & end dates'}
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs font-medium">
          {error}
        </div>
      )}

      {/* Compact Airbnb-Style 1-Month Calendar */}
      <div className="max-w-[340px] mx-auto border border-neutral-200 rounded-3xl p-5 bg-white shadow-xs space-y-3">
        {/* Centered Month Header with Flanking Arrows */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => handleNav(-1)}
            disabled={activeMonth <= minMonth}
            aria-label="Previous month"
            className="p-2 rounded-full hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-black">{formatMonthTitle(activeMonth)}</span>
          <button
            type="button"
            onClick={() => handleNav(1)}
            disabled={activeMonth >= maxMonth}
            aria-label="Next month"
            className="p-2 rounded-full hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((wd) => (
            <span key={wd} className="text-[11px] font-semibold text-neutral-400 py-1.5">
              {wd}
            </span>
          ))}
        </div>

        {/* Date Cells with Continuous Range Band */}
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {leadingBlanks.map((_, i) => (
            <div key={`blank-${i}`} className="h-10" />
          ))}

          {days.map((dayStr) => {
            const dayNum = parseInt(dayStr.split('-')[2], 10);
            const isPast = dayStr < todayIST;
            const lockType = mode === 'live' ? liveLockMap.get(dayStr) || 'free' : 'free';
            const isBooked = mode === 'live' && lockType === 'booked';
            const isManualBlocked = mode === 'draft' ? draftSet.has(dayStr) : lockType === 'manual';
            const isSelected = pendingSet.has(dayStr) || rangeStart === dayStr;
            const isHover = hoverRangeSet.has(dayStr);
            const disabled = isPast || isBooked;

            const activeHere = !disabled && isHighlightedDay(dayStr);
            const prevActive = activeHere && isHighlightedDay(addDaysStr(dayStr, -1));
            const nextActive = activeHere && isHighlightedDay(addDaysStr(dayStr, 1));
            const isMiddle = prevActive && nextActive;
            const isEndpoint = activeHere && !isMiddle;

            return (
              <div
                key={dayStr}
                className={`relative h-10 flex items-center justify-center ${
                  isMiddle ? 'bg-neutral-100' : ''
                }`}
                onMouseEnter={() => {
                  if (selectionMode === 'range' && rangeStart && !disabled) {
                    setHoverDate(dayStr);
                  }
                }}
                onMouseLeave={() => {
                  if (hoverDate === dayStr) setHoverDate('');
                }}
              >
                {activeHere && !isMiddle && nextActive && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 right-0 w-1/2 bg-neutral-100"
                  />
                )}
                {activeHere && !isMiddle && prevActive && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1/2 bg-neutral-100"
                  />
                )}

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => handleDayClick(dayStr)}
                  aria-label={`${dayStr}${isBooked ? ' booked' : isManualBlocked ? ' blocked' : ''}`}
                  className={`relative z-10 w-9 h-9 rounded-full text-xs flex items-center justify-center transition ${
                    isPast
                      ? 'text-neutral-300 line-through cursor-not-allowed'
                      : isBooked
                        ? 'text-neutral-300 line-through cursor-not-allowed'
                        : isSelected || (isEndpoint && (isManualBlocked || isSelected))
                          ? 'bg-black text-white font-bold shadow-xs'
                          : isMiddle
                            ? 'text-black font-semibold hover:bg-neutral-200/70'
                            : isHover
                              ? 'bg-neutral-900 text-white font-bold'
                              : isManualBlocked
                                ? 'bg-black text-white font-bold shadow-xs'
                                : 'text-neutral-900 font-medium hover:border hover:border-black'
                  }`}
                >
                  {dayNum}
                </button>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] text-neutral-500 pt-3 border-t border-neutral-100">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full border border-neutral-400 bg-white inline-block" />
            Available
          </span>
          {mode === 'live' && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-neutral-200 inline-block" />
              Booked
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-black inline-block" />
            Blocked
          </span>
        </div>
      </div>

      {/* Summary & Action Controls */}
      {mode === 'draft' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-neutral-700 inline-flex items-center gap-1.5">
              <CalendarOff className="w-3.5 h-3.5" />
              <span>
                {draftBlockedDates.length === 0
                  ? 'No unavailable dates selected (all future dates open)'
                  : `${draftBlockedDates.length} ${draftBlockedDates.length === 1 ? 'date' : 'dates'} marked unavailable`}
              </span>
            </span>
            {draftBlockedDates.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeDraftBlockedDates?.([])}
                className="font-bold text-neutral-500 hover:text-black underline"
              >
                Clear all
              </button>
            )}
          </div>

          {draftBlockedDates.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {draftBlockedDates.slice(0, 12).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() =>
                    onChangeDraftBlockedDates?.(draftBlockedDates.filter((x) => x !== d))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-neutral-100 hover:bg-neutral-200 text-[11px] font-semibold text-black"
                >
                  <span>{formatDisplayDate(d)}</span>
                  <X className="w-3 h-3 text-neutral-500" />
                </button>
              ))}
              {draftBlockedDates.length > 12 && (
                <span className="text-[11px] text-neutral-500 self-center">
                  +{draftBlockedDates.length - 12} more
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {mode === 'live' && pendingSelection.length > 0 && (
        <div className="p-3 bg-neutral-50 border border-neutral-200 rounded-2xl space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-black">
              {pendingSelection.length} {pendingSelection.length === 1 ? 'date' : 'dates'} selected
            </span>
            <button
              type="button"
              onClick={() => setPendingSelection([])}
              className="text-neutral-500 hover:text-black font-semibold underline"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {pendingHasFree && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await onBlockDates?.(pendingSelection);
                  if (ok) setPendingSelection([]);
                }}
                className="flex-1 py-2 px-3 rounded-full bg-black hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Block Selected'}</span>
              </button>
            )}
            {pendingHasManual && (
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  const ok = await onUnblockDates?.(pendingSelection);
                  if (ok) setPendingSelection([]);
                }}
                className="flex-1 py-2 px-3 rounded-full bg-white border border-black hover:bg-neutral-100 text-black text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Unblock Selected'}</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ManageAvailabilityPanel;
