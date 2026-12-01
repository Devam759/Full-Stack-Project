import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, AlertCircle } from 'lucide-react';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

export function getTodayISTString() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

export function addMonthsToMonthStr(monthStr, offset) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthTitle(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return 'Select date';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function getDaysCountInclusive(startStr, endStr) {
  if (!startStr || !endStr || endStr < startStr) return 0;
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  const startMs = Date.UTC(sy, sm - 1, sd);
  const endMs = Date.UTC(ey, em - 1, ed);
  return Math.round((endMs - startMs) / 86400_000) + 1;
}

export function enumerateDateStrings(startStr, endStr) {
  const result = [];
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  let cur = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  while (cur <= end) {
    const dt = new Date(cur);
    result.push(
      `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
        dt.getUTCDate(),
      ).padStart(2, '0')}`,
    );
    cur += 86400_000;
  }
  return result;
}

function buildFallbackMonthDays(monthStr, todayIST) {
  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStr = `${monthStr}-${String(d).padStart(2, '0')}`;
    days.push({
      day: dayStr,
      status: dayStr < todayIST ? 'taken' : 'free',
    });
  }
  return days;
}

export function AvailabilityCalendar({
  baseMonth,
  minMonth,
  maxBaseMonth,
  availabilityByMonth,
  loading = false,
  startDate = '',
  endDate = '',
  minDays = 1,
  maxDays = 30,
  singleMonth = false,
  selectionMode = 'range', // 'range' | 'start' | 'end'
  showLegend = true,
  embedded = false,
  onSelectRange,
  onMonthChange,
}) {
  const [hoverDate, setHoverDate] = useState('');
  const [rangeError, setRangeError] = useState('');

  const todayIST = useMemo(() => getTodayISTString(), []);
  const rightMonth = useMemo(() => addMonthsToMonthStr(baseMonth, 1), [baseMonth]);

  // Build quick lookup map of day -> status across all loaded months
  const dayStatusMap = useMemo(() => {
    const map = new Map();
    for (const days of Object.values(availabilityByMonth || {})) {
      for (const d of days || []) {
        map.set(d.day, d.status);
      }
    }
    return map;
  }, [availabilityByMonth]);

  const isDayUnavailable = (dayStr) => {
    if (dayStr < todayIST) return true;
    const status = dayStatusMap.get(dayStr);
    return status === 'taken';
  };

  const isRangeValid = (startStr, endStr) => {
    if (!startStr || !endStr || endStr < startStr) return false;
    const days = enumerateDateStrings(startStr, endStr);
    return days.every((d) => !isDayUnavailable(d));
  };

  const hoverDuration =
    startDate && !endDate && hoverDate && hoverDate >= startDate
      ? getDaysCountInclusive(startDate, hoverDate)
      : 0;

  const canShowHoverPreview =
    Boolean(startDate && !endDate && hoverDate && hoverDate >= startDate) &&
    hoverDuration >= minDays &&
    hoverDuration <= maxDays &&
    isRangeValid(startDate, hoverDate);

  const effectiveEnd = endDate || (canShowHoverPreview ? hoverDate : '');

  const isSingleDayOnly = maxDays === 1 && minDays <= 1;

  const handleDayClick = (dayStr) => {
    if (isDayUnavailable(dayStr)) return;
    setRangeError('');

    if (selectionMode === 'start') {
      if (isSingleDayOnly) {
        onSelectRange(dayStr, dayStr);
        return;
      }
      if (endDate && endDate >= dayStr) {
        const dur = getDaysCountInclusive(dayStr, endDate);
        if (dur >= minDays && dur <= maxDays && isRangeValid(dayStr, endDate)) {
          onSelectRange(dayStr, endDate);
          return;
        }
      }
      onSelectRange(dayStr, '');
      return;
    }

    if (selectionMode === 'end') {
      if (!startDate) {
        onSelectRange(dayStr, isSingleDayOnly ? dayStr : '');
        return;
      }
      if (dayStr < startDate) {
        setRangeError('Return date cannot be earlier than start date.');
        return;
      }
      if (!isRangeValid(startDate, dayStr)) {
        setRangeError('Selected range overlaps booked or unavailable dates.');
        return;
      }
      const duration = getDaysCountInclusive(startDate, dayStr);
      if (duration < minDays) {
        setRangeError(`Minimum borrowing duration for this item is ${minDays} days.`);
        return;
      }
      if (duration > maxDays) {
        setRangeError(`Maximum borrowing duration for this item is ${maxDays} days.`);
        return;
      }
      onSelectRange(startDate, dayStr);
      return;
    }

    // Starting fresh or resetting after a completed range or clicking earlier than startDate
    if (!startDate || (startDate && endDate) || dayStr < startDate) {
      onSelectRange(dayStr, isSingleDayOnly ? dayStr : '');
      return;
    }

    // Completing range [startDate, dayStr]
    if (!isRangeValid(startDate, dayStr)) {
      setRangeError('Selected range overlaps booked or unavailable dates.');
      return;
    }

    const duration = getDaysCountInclusive(startDate, dayStr);
    if (duration < minDays) {
      setRangeError(`Minimum borrowing duration for this item is ${minDays} days.`);
      return;
    }
    if (duration > maxDays) {
      setRangeError(`Maximum borrowing duration for this item is ${maxDays} days.`);
      return;
    }

    onSelectRange(startDate, dayStr);
  };

  const handleClearDates = () => {
    setHoverDate('');
    setRangeError('');
    onSelectRange('', '');
  };

  const renderMonthGrid = (monthStr, hideOnMobile = false) => {
    const [y, m] = monthStr.split('-').map(Number);
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const days =
      availabilityByMonth?.[monthStr] && availabilityByMonth[monthStr].length > 0
        ? availabilityByMonth[monthStr]
        : buildFallbackMonthDays(monthStr, todayIST);

    const leadingBlanks = Array.from({ length: firstWeekday });

    return (
      <div className={hideOnMobile ? 'hidden md:block space-y-3' : 'space-y-3'}>
        <div className="text-center text-sm font-bold text-black">{formatMonthTitle(monthStr)}</div>

        {/* Weekday Headers (Sun - Sat) */}
        <div className="grid grid-cols-7 text-center">
          {WEEKDAYS.map((wd) => (
            <span key={wd} className="text-[11px] font-semibold text-neutral-400 py-1.5">
              {wd}
            </span>
          ))}
        </div>

        {/* Date Cells */}
        <div className="grid grid-cols-7 gap-y-1 text-center">
          {leadingBlanks.map((_, i) => (
            <div key={`blank-${monthStr}-${i}`} className="h-10" />
          ))}

          {days.map((d) => {
            const dayStr = d.day;
            const dayNum = parseInt(dayStr.split('-')[2], 10);
            const unavailable = isDayUnavailable(dayStr);
            const endModeInvalid =
              selectionMode === 'end' &&
              Boolean(startDate) &&
              (dayStr < startDate ||
                getDaysCountInclusive(startDate, dayStr) < minDays ||
                getDaysCountInclusive(startDate, dayStr) > maxDays ||
                !isRangeValid(startDate, dayStr));
            const isDisabled = unavailable || endModeInvalid;
            const isStart = Boolean(startDate && dayStr === startDate);
            const isEnd = Boolean(effectiveEnd && dayStr === effectiveEnd);
            const isBetween = Boolean(
              startDate && effectiveEnd && dayStr > startDate && dayStr < effectiveEnd,
            );
            const hasRangeBand = Boolean(startDate && effectiveEnd && effectiveEnd !== startDate);

            return (
              <div
                key={dayStr}
                className={`relative h-10 flex items-center justify-center ${
                  isBetween ? 'bg-neutral-100' : ''
                }`}
                onMouseEnter={() => {
                  if (startDate && !endDate && !isDisabled) {
                    setHoverDate(dayStr);
                  }
                }}
                onMouseLeave={() => {
                  if (hoverDate === dayStr) setHoverDate('');
                }}
              >
                {/* Continuous half-band behind Start / End circular endpoints */}
                {hasRangeBand && isStart && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 right-0 w-1/2 bg-neutral-100"
                  />
                )}
                {hasRangeBand && isEnd && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1/2 bg-neutral-100"
                  />
                )}

                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleDayClick(dayStr)}
                  aria-label={`${dayStr}${isDisabled ? ' unavailable' : ''}`}
                  aria-pressed={isStart || isEnd}
                  className={`relative z-10 w-9 h-9 rounded-full text-xs flex items-center justify-center transition ${
                    unavailable
                      ? 'text-neutral-300 line-through cursor-not-allowed'
                      : endModeInvalid
                        ? 'text-neutral-300 cursor-not-allowed'
                        : isStart || isEnd
                          ? 'bg-black text-white font-bold shadow-xs'
                          : isBetween
                            ? 'text-black font-semibold hover:bg-neutral-200/70'
                            : 'text-neutral-900 font-medium hover:border hover:border-black'
                  }`}
                >
                  {dayNum}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const selectedDaysCount =
    startDate && endDate ? getDaysCountInclusive(startDate, endDate) : startDate ? 1 : 0;

  return (
    <div
      className={
        embedded
          ? 'space-y-4'
          : 'p-6 bg-white border border-neutral-200 rounded-xl shadow-xs space-y-5'
      }
    >
      {/* Header + Navigation */}
      {embedded ? (
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => onMonthChange(-1)}
            disabled={baseMonth <= minMonth}
            className="p-2 rounded-full hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Previous Month"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onMonthChange(1)}
            disabled={baseMonth >= maxBaseMonth}
            className="p-2 rounded-full hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
            aria-label="Next Month"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-bold text-black">
              <CalendarIcon className="w-4 h-4 text-black" />
              <span>
                {startDate && endDate
                  ? `${selectedDaysCount} ${selectedDaysCount === 1 ? 'day' : 'days'} selected`
                  : startDate
                    ? 'Select return date'
                    : 'Select borrowing dates'}
              </span>
            </div>
            <p className="text-xs text-neutral-500 mt-0.5">
              {startDate && endDate
                ? `${formatDisplayDate(startDate)} – ${formatDisplayDate(endDate)}`
                : `Allowed duration: ${minDays} to ${maxDays} days (IST)`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {(startDate || endDate) && (
              <button
                type="button"
                onClick={handleClearDates}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-neutral-700 hover:text-black hover:bg-neutral-100 underline transition"
              >
                Clear dates
              </button>
            )}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onMonthChange(-1)}
                disabled={baseMonth <= minMonth}
                className="p-2 rounded-full border border-neutral-200 hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Previous Month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onMonthChange(1)}
                disabled={baseMonth >= maxBaseMonth}
                className="p-2 rounded-full border border-neutral-200 hover:bg-neutral-100 text-neutral-800 transition disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Next Month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Banner for Invalid Ranges */}
      {rangeError && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span className="font-medium">{rangeError}</span>
        </div>
      )}

      {/* Two-Month Desktop / Single-Month Grid */}
      {loading && !availabilityByMonth?.[baseMonth] ? (
        <div className="py-12 text-center text-xs text-neutral-400">Loading availability...</div>
      ) : singleMonth ? (
        <div>{renderMonthGrid(baseMonth, false)}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {renderMonthGrid(baseMonth, false)}
          {renderMonthGrid(rightMonth, true)}
        </div>
      )}

      {/* Legend */}
      {showLegend && (
        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-neutral-500 pt-3 border-t border-neutral-100">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full border border-neutral-400 bg-white inline-block" />
            <span>Available</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-neutral-200 inline-block" />
            <span>Booked / Unavailable</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-black inline-block" />
            <span>Selected Dates</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default AvailabilityCalendar;
