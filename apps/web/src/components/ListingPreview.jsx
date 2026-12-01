import React from 'react';
import { Image as ImageIcon, CheckCircle2, Calendar, Users, ShieldCheck } from 'lucide-react';
import { formatPaise, toPaise } from '@borrowloop/shared';
import { CATEGORIES, CONDITIONS } from '../constants.js';

const CATEGORY_LABEL_MAP = new Map(CATEGORIES.map((c) => [c.value, c.label]));
const CONDITION_LABEL_MAP = new Map(CONDITIONS.map((c) => [c.value, c.label]));

function safeToPaise(val) {
  if (val === '' || val === null || val === undefined) return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return null;
  try {
    return toPaise(String(val));
  } catch {
    return null;
  }
}

export function ListingPreview({
  title,
  category,
  condition,
  primaryPhoto,
  rentRupees,
  depositRupees,
  minDays,
  maxDays,
  selectedCommunityNames = [],
}) {
  const categoryLabel = CATEGORY_LABEL_MAP.get(category) || 'Category';
  const conditionLabel = CONDITION_LABEL_MAP.get(condition) || condition || 'Condition';
  const rentPaise = safeToPaise(rentRupees);
  const depositPaise = safeToPaise(depositRupees);

  return (
    <div className="space-y-4">
      {/* Live Listing Preview Card */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
            Listing Preview
          </h2>
          <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
            Demo money
          </span>
        </div>

        <div className="border border-neutral-200 rounded-2xl bg-white">
          <div className="sharp-image-frame relative aspect-[5/4] w-full bg-neutral-100 rounded-none flex items-center justify-center overflow-hidden">
            {primaryPhoto ? (
              <img
                src={primaryPhoto}
                alt={title || 'Item preview'}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-neutral-400 px-4 text-center">
                <ImageIcon className="w-8 h-8 mb-1.5 text-neutral-300" />
                <span className="text-xs font-medium">Primary photo will appear here</span>
              </div>
            )}

            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-bold bg-black/75 text-white backdrop-blur-md">
              {conditionLabel}
            </span>
          </div>

          <div className="p-4 space-y-3">
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-neutral-400 truncate">
                {categoryLabel}
              </div>
              <h3 className="font-heading font-bold text-neutral-900 text-base leading-snug line-clamp-2">
                {title.trim() ? title : 'Your item title'}
              </h3>
            </div>

            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-lg font-heading font-extrabold text-black">
                    {rentPaise === null ? '₹—' : rentPaise === 0 ? 'Free' : formatPaise(rentPaise)}
                  </span>
                  {rentPaise !== null && rentPaise > 0 && (
                    <span className="text-xs text-neutral-500 font-medium"> / day</span>
                  )}
                </div>
                <span className="text-[11px] font-semibold text-neutral-500 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-neutral-400" />
                  {depositPaise === null
                    ? 'Deposit: —'
                    : depositPaise === 0
                      ? 'No deposit'
                      : `Deposit: ${formatPaise(depositPaise)}`}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-neutral-500 pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                  <span>
                    {minDays || 1}–{maxDays || 7} days
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 truncate max-w-[55%]">
                  <Users className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                  <span className="truncate">
                    {selectedCommunityNames.length === 0
                      ? 'No community selected'
                      : selectedCommunityNames.length === 1
                        ? selectedCommunityNames[0]
                        : `${selectedCommunityNames.length} communities`}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Listing Tips Panel */}
      <div className="bg-white border border-neutral-200 rounded-2xl p-5 shadow-xs space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-neutral-500">
          Listing Tips
        </h2>
        <ul className="space-y-2 text-xs text-neutral-600">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-black shrink-0 mt-0.5" />
            <span>Upload clear photos from multiple angles.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-black shrink-0 mt-0.5" />
            <span>Write an accurate description with included accessories.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-black shrink-0 mt-0.5" />
            <span>Set transparent daily borrowing prices.</span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-black shrink-0 mt-0.5" />
            <span>Clearly explain the refundable security deposit.</span>
          </li>
        </ul>
      </div>
    </div>
  );
}

export default ListingPreview;
