import React from 'react';
import { MapPin, Star, Truck } from 'lucide-react';
import { formatPaise } from '@borrowloop/shared';

export function MarketplaceItemCard({ item, viewMode = 'grid', onSelect }) {
  const cardImg =
    item.photoVariants?.[0]?.card ||
    item.photos?.[0] ||
    'https://placehold.co/600x480?text=No+Photo';
  const ownerName = item.ownerId?.name || 'Neighbor';
  const ownerRating = item.ownerId?.ratingAvg ? Number(item.ownerId.ratingAvg).toFixed(1) : null;
  const hasDelivery = item.pickupOptions?.includes('delivery');
  const isFree = item.rentPerDayPaise === 0;

  if (viewMode === 'list') {
    return (
      <div
        onClick={() => onSelect(item._id)}
        className="bg-white border border-neutral-200 rounded-2xl overflow-hidden hover:border-neutral-400 hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col sm:flex-row group"
      >
        <div className="relative aspect-[5/4] sm:w-56 shrink-0 bg-neutral-100 overflow-hidden">
          <img
            src={cardImg}
            alt={item.title}
            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
            loading="lazy"
          />
          <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/75 text-white backdrop-blur-md capitalize">
            {(item.condition || 'good').replace('_', ' ')}
          </span>
        </div>

        <div className="p-5 flex-1 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-heading font-bold text-base text-black group-hover:text-neutral-700 transition">
              {item.title}
            </h2>
            {ownerRating && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-black shrink-0">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                {ownerRating}
              </span>
            )}
          </div>

          <div className="pt-3 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs text-neutral-500">
              <span className="font-semibold text-neutral-700">{ownerName}</span>
              {item.distanceBand && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  {item.distanceBand}
                </span>
              )}
              {hasDelivery && (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <Truck className="w-3.5 h-3.5" /> Delivery
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-base font-extrabold text-black">
                  {isFree ? 'Free' : `${formatPaise(item.rentPerDayPaise)} / day`}
                </div>
                <div className="text-[11px] text-neutral-400">
                  {item.depositPaise > 0
                    ? `Deposit: ${formatPaise(item.depositPaise)}`
                    : 'No deposit'}
                </div>
              </div>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                Demo money
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onSelect(item._id)}
      className="bg-white border border-neutral-200 rounded-2xl overflow-hidden hover:border-neutral-400 hover:shadow-lg transition-all duration-200 cursor-pointer flex flex-col group"
    >
      {/* 5:4 Image Container */}
      <div className="relative aspect-[5/4] w-full bg-neutral-100 overflow-hidden">
        <img
          src={cardImg}
          alt={item.title}
          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
          loading="lazy"
        />

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/75 text-white backdrop-blur-md capitalize">
            {(item.condition || 'good').replace('_', ' ')}
          </span>
          {hasDelivery && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-600/90 text-white backdrop-blur-md">
              Delivery
            </span>
          )}
        </div>

        {ownerRating && (
          <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-md px-2 py-0.5 rounded-full text-[11px] font-bold text-black flex items-center gap-1 shadow-xs">
            <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
            <span>{ownerRating}</span>
          </div>
        )}

        {item.distanceBand && (
          <div className="absolute bottom-3 left-3 bg-white/95 backdrop-blur-md px-2.5 py-1 rounded-full text-[11px] font-bold text-black flex items-center gap-1 shadow-xs">
            <MapPin className="w-3 h-3 text-neutral-700" />
            <span>{item.distanceBand}</span>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <h2 className="font-heading font-bold text-neutral-900 text-[15px] leading-snug line-clamp-2 group-hover:text-black transition">
          {item.title}
        </h2>

        {/* Price Hierarchy + Demo Money */}
        <div className="pt-3 border-t border-neutral-100 flex items-end justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-1">
              <span className="text-lg font-heading font-extrabold text-black">
                {isFree ? 'Free' : formatPaise(item.rentPerDayPaise)}
              </span>
              {!isFree && <span className="text-[11px] text-neutral-500 font-medium">/ day</span>}
            </div>
            <div className="text-[11px] text-neutral-400 font-medium">
              {item.depositPaise > 0
                ? `Refundable deposit: ${formatPaise(item.depositPaise)}`
                : 'No security deposit'}
            </div>
          </div>

          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
            Demo money
          </span>
        </div>
      </div>
    </div>
  );
}

export default MarketplaceItemCard;
