import React, { useState } from 'react';
import { Users, Package, MapPin, Globe, Lock, ArrowRight } from 'lucide-react';

function CategoryFallbackIllustration({ category }) {
  switch (category) {
    case 'College / University':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <path
            d="M120 42L48 74L120 106L192 74L120 42Z"
            stroke="#171717"
            strokeWidth="2.5"
            fill="#FFFFFF"
          />
          <path
            d="M74 86V122C74 134 95 144 120 144C145 144 166 134 166 122V86"
            stroke="#171717"
            strokeWidth="2.5"
          />
          <path d="M180 80V122" stroke="#171717" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="180" cy="126" r="4" fill="#171717" />
        </svg>
      );
    case 'Residential Society':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <rect
            x="52"
            y="54"
            width="60"
            height="92"
            rx="4"
            fill="#FFFFFF"
            stroke="#171717"
            strokeWidth="2.5"
          />
          <rect
            x="128"
            y="38"
            width="60"
            height="108"
            rx="4"
            fill="#FFFFFF"
            stroke="#171717"
            strokeWidth="2.5"
          />
          <path d="M36 146H204" stroke="#171717" strokeWidth="2.5" strokeLinecap="round" />
          <rect x="68" y="72" width="10" height="10" fill="#171717" />
          <rect x="86" y="72" width="10" height="10" fill="#171717" />
          <rect x="68" y="94" width="10" height="10" fill="#171717" />
          <rect x="86" y="94" width="10" height="10" fill="#171717" />
          <rect x="144" y="56" width="10" height="10" fill="#171717" />
          <rect x="162" y="56" width="10" height="10" fill="#171717" />
          <rect x="144" y="78" width="10" height="10" fill="#171717" />
          <rect x="162" y="78" width="10" height="10" fill="#171717" />
        </svg>
      );
    case 'Sports & Fitness':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <circle cx="120" cy="90" r="44" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
          <path d="M84 64C102 82 102 98 84 116" stroke="#171717" strokeWidth="2.2" />
          <path d="M156 64C138 82 138 98 156 116" stroke="#171717" strokeWidth="2.2" />
          <path d="M76 90H164" stroke="#171717" strokeWidth="2" />
        </svg>
      );
    case 'Technology':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <rect
            x="76"
            y="46"
            width="88"
            height="88"
            rx="12"
            fill="#FFFFFF"
            stroke="#171717"
            strokeWidth="2.5"
          />
          <rect x="98" y="68" width="44" height="44" rx="6" fill="#171717" />
          <path
            d="M104 34V46M136 34V46M104 134V146M136 134V146M64 74H76M64 106H76M164 74H176M164 106H176"
            stroke="#171717"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'Books & Education':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <path
            d="M56 54C78 46 102 50 120 62C138 50 162 46 184 54V132C162 124 138 128 120 140C102 128 78 124 56 132V54Z"
            fill="#FFFFFF"
            stroke="#171717"
            strokeWidth="2.5"
          />
          <path d="M120 62V140" stroke="#171717" strokeWidth="2.5" />
        </svg>
      );
    case 'Hobbies & Interests':
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <circle cx="96" cy="92" r="36" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
          <circle
            cx="144"
            cy="92"
            r="36"
            stroke="#171717"
            strokeWidth="2.5"
            strokeDasharray="5 5"
          />
          <circle cx="120" cy="92" r="8" fill="#171717" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 240 180" className="w-full h-full" fill="none" aria-hidden="true">
          <rect width="240" height="180" fill="#F0F0EE" />
          <circle cx="92" cy="90" r="32" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
          <circle cx="148" cy="90" r="32" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
          <circle cx="120" cy="70" r="24" fill="#FFFFFF" stroke="#171717" strokeWidth="2.5" />
          <circle cx="120" cy="90" r="6" fill="#171717" />
        </svg>
      );
  }
}

export function CommunityCard({ community, onOpen, onJoin, joiningId }) {
  const [imgError, setImgError] = useState(false);
  const commId = community.id || community._id;
  const isMember = community.membershipStatus === 'active';
  const isPending = community.membershipStatus === 'pending';
  const isCreator = community.isOwner || community.userRole === 'owner';
  const needsApproval =
    community.membershipApproval === 'admin_approval' || community.type === 'private';

  const locationLine = [community.locality, community.city].filter(Boolean).join(', ');

  return (
    <article
      onClick={() => onOpen(commId)}
      className="group bg-white rounded-2xl border border-[#E4E4E1] hover:border-[#171717] p-4 shadow-xs hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 motion-reduce:transition-none motion-reduce:transform-none cursor-pointer flex flex-col sm:flex-row gap-4 sm:gap-5 items-stretch h-full"
    >
      {/* LEFT SIDE: Cover Image + Public/Private Badge */}
      <div className="relative w-full sm:w-44 md:w-48 aspect-[4/3] min-h-[144px] shrink-0 rounded-xl bg-[#F0F0EE] overflow-hidden">
        {community.coverImageUrl && !imgError ? (
          <img
            src={community.coverImageUrl}
            alt={community.name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 motion-reduce:transition-none motion-reduce:transform-none"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300 motion-reduce:transition-none motion-reduce:transform-none">
            <CategoryFallbackIllustration category={community.category} />
          </div>
        )}

        <span
          className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shadow-xs ${
            community.type === 'public'
              ? 'bg-white/95 text-[#171717] border border-[#E4E4E1]'
              : 'bg-[#171717] text-white'
          }`}
        >
          {community.type === 'public' ? (
            <Globe className="w-2.5 h-2.5" />
          ) : (
            <Lock className="w-2.5 h-2.5" />
          )}
          <span className="capitalize">{community.type}</span>
        </span>
      </div>

      {/* RIGHT SIDE: Community Info, Stats & Actions */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-3 py-0.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {locationLine && (
              <p className="text-[11px] font-medium text-[#777777] flex items-center gap-1 truncate">
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">{locationLine}</span>
                {community.distanceBand && <span>• {community.distanceBand}</span>}
              </p>
            )}
            {community.category && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F7F7F5] text-[#171717] border border-[#E4E4E1] shrink-0">
                {community.category}
              </span>
            )}
          </div>

          <h3 className="font-heading font-bold text-base text-[#171717] leading-snug line-clamp-1">
            {community.name}
          </h3>

          {community.description ? (
            <p className="text-xs text-[#777777] line-clamp-2 leading-relaxed max-w-prose">
              {community.description}
            </p>
          ) : (
            community.type === 'private' &&
            !isMember && (
              <p className="text-xs text-[#777777] italic line-clamp-2">
                Private circle • Join to view community details and listings.
              </p>
            )
          )}
        </div>

        <div className="pt-2.5 border-t border-[#E4E4E1] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-[#777777]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#171717]">
              <Users className="w-3.5 h-3.5 text-[#777777]" />
              <span>{community.memberCount ?? 0} members</span>
            </span>
            {typeof community.itemCount === 'number' && (
              <span className="inline-flex items-center gap-1">
                <Package className="w-3.5 h-3.5 text-[#777777]" />
                <span>{community.itemCount} items</span>
              </span>
            )}
          </div>

          <div className="shrink-0">
            {isCreator || isMember ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpen(commId);
                }}
                className="py-1.5 px-3.5 rounded-full bg-[#171717] hover:bg-neutral-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
              >
                <span>{isCreator ? 'Open & Manage' : 'Joined • Open'}</span>
                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform motion-reduce:transition-none" />
              </button>
            ) : isPending ? (
              <span className="inline-block py-1.5 px-3.5 rounded-full bg-[#F0F0EE] text-[#777777] text-xs font-bold border border-[#E4E4E1]">
                Request Pending
              </span>
            ) : (
              <button
                type="button"
                disabled={joiningId === commId}
                onClick={(e) => {
                  e.stopPropagation();
                  onJoin(community);
                }}
                className="py-1.5 px-3.5 rounded-full border border-[#171717] bg-white hover:bg-[#171717] text-[#171717] hover:text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <span>
                  {joiningId === commId
                    ? 'Submitting...'
                    : needsApproval
                      ? 'Request to Join'
                      : 'Join Community'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

export default CommunityCard;
