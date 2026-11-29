import React, { useState, useEffect } from 'react';
import { X, SlidersHorizontal } from 'lucide-react';

const DISTANCE_OPTIONS = [
  { value: 1000, label: '1 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
  { value: 25000, label: '25 km' },
  { value: 50000, label: '50 km' },
];

export function CommunityFilterDrawer({
  isOpen,
  onClose,
  filters,
  onApply,
  onClearAll,
  resultCount,
}) {
  const [draft, setDraft] = useState(filters);

  useEffect(() => {
    if (isOpen) {
      setDraft(filters);
    }
  }, [isOpen, filters]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-stretch sm:items-start">
      <div
        className="fixed inset-0 bg-black/20 backdrop-blur-[2px] transition-opacity motion-reduce:transition-none"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Community filters"
        className="relative z-10 w-full sm:w-[390px] bg-white h-full sm:h-auto sm:max-h-[calc(100vh-2rem)] sm:my-4 sm:mr-4 sm:rounded-3xl flex flex-col border border-[#E4E4E1] shadow-2xl overflow-hidden"
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E1] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#171717]" />
            <h2 className="text-sm font-heading font-bold text-[#171717]">Filters</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="p-1.5 rounded-full hover:bg-[#F0F0EE] text-[#777777] hover:text-[#171717] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Distance Radius */}
          <div className="space-y-2.5">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#777777]">
              Distance Radius
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {DISTANCE_OPTIONS.map((opt) => {
                const active = Number(draft.radiusMeters) === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, radiusMeters: opt.value }))}
                    className={`py-2 px-1 rounded-xl text-xs font-bold border transition text-center ${
                      active
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#E4E4E1] hover:bg-[#F0F0EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Privacy Segmented Control */}
          <div className="space-y-2.5 pt-4 border-t border-[#E4E4E1]">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#777777]">
              Privacy
            </span>
            <div className="grid grid-cols-3 p-1 rounded-xl bg-[#F0F0EE] border border-[#E4E4E1] gap-1">
              {[
                { value: 'all', label: 'Any' },
                { value: 'public', label: 'Public' },
                { value: 'private', label: 'Private' },
              ].map((opt) => {
                const active = draft.privacy === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, privacy: opt.value }))}
                    className={`py-1.5 px-3 rounded-lg text-xs font-bold transition ${
                      active
                        ? 'bg-white text-[#171717] shadow-xs'
                        : 'text-[#777777] hover:text-[#171717]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Membership Availability */}
          <div className="space-y-2.5 pt-4 border-t border-[#E4E4E1]">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-[#777777]">
              Membership Availability
            </span>
            <div className="flex flex-wrap gap-2">
              {[
                { value: 'all', label: 'All Communities' },
                { value: 'auto', label: 'Instant Join' },
                { value: 'admin_approval', label: 'Approval Required' },
              ].map((opt) => {
                const active = draft.approval === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, approval: opt.value }))}
                    className={`py-2 px-3.5 rounded-full text-xs font-bold border transition ${
                      active
                        ? 'bg-[#171717] text-white border-[#171717]'
                        : 'bg-white text-[#171717] border-[#E4E4E1] hover:bg-[#F0F0EE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-5 py-4 border-t border-[#E4E4E1] bg-white flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              onClearAll();
              onClose();
            }}
            className="px-4 py-2.5 rounded-full border border-[#E4E4E1] hover:border-[#171717] text-xs font-bold text-[#171717] transition"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-1 py-2.5 px-5 rounded-full bg-[#171717] hover:bg-neutral-800 text-white text-xs font-bold transition"
          >
            {typeof resultCount === 'number' ? `Show Results (${resultCount})` : 'Show Results'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default CommunityFilterDrawer;
