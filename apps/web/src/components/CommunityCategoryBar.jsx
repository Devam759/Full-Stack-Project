import React, { useRef } from 'react';
import {
  LayoutGrid,
  GraduationCap,
  Building2,
  MapPin,
  Dumbbell,
  Cpu,
  BookOpen,
  Palette,
  Compass,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { BUSINESS_CONFIG } from '@borrowloop/shared';

const CATEGORY_ICONS = {
  '': LayoutGrid,
  'College / University': GraduationCap,
  'Residential Society': Building2,
  Neighborhood: MapPin,
  'Sports & Fitness': Dumbbell,
  Technology: Cpu,
  'Books & Education': BookOpen,
  'Hobbies & Interests': Palette,
  Other: Compass,
};

const CATEGORY_ITEMS = [
  { id: '', label: 'All Communities' },
  ...BUSINESS_CONFIG.COMMUNITY_CATEGORIES.map((cat) => ({ id: cat, label: cat })),
];

export function CommunityCategoryBar({ selectedCategory, onSelectCategory }) {
  const scrollRef = useRef(null);

  const scrollByAmount = (delta) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  return (
    <div className="relative flex items-center gap-2">
      <button
        type="button"
        onClick={() => scrollByAmount(-240)}
        aria-label="Scroll categories left"
        className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#E4E4E1] bg-white hover:bg-[#F0F0EE] text-[#171717] transition shrink-0"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div
        ref={scrollRef}
        role="tablist"
        aria-label="Community categories"
        className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1 flex-1"
      >
        {CATEGORY_ITEMS.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id] || Compass;
          const isActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id || 'all'}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectCategory(cat.id)}
              className={`group flex items-center gap-2 px-4 py-2.5 rounded-full border text-xs whitespace-nowrap transition-all shrink-0 motion-reduce:transition-none ${
                isActive
                  ? 'bg-[#171717] text-white border-[#171717] font-bold shadow-xs'
                  : 'bg-white text-[#777777] border-[#E4E4E1] hover:bg-[#F0F0EE] hover:text-[#171717] font-semibold'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 transition-transform motion-reduce:transition-none group-hover:scale-110 ${
                  isActive ? 'text-white' : 'text-[#777777] group-hover:text-[#171717]'
                }`}
              />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(240)}
        aria-label="Scroll categories right"
        className="hidden md:inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#E4E4E1] bg-white hover:bg-[#F0F0EE] text-[#171717] transition shrink-0"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

export default CommunityCategoryBar;
