import React from 'react';

export function SkeletonBar({ className = '', dark = false }) {
  return (
    <div
      aria-hidden="true"
      className={`${dark ? 'animate-skeleton-dark' : 'animate-skeleton'} rounded-xl ${className}`}
    />
  );
}

export function CardGridSkeleton({ count = 6, columns = 4 }) {
  const gridColsClass =
    columns === 3
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
      : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4';
  return (
    <div aria-busy="true" aria-label="Loading cards" className={`grid ${gridColsClass} gap-6`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-neutral-200 rounded-2xl overflow-hidden shadow-xs flex flex-col"
        >
          <div className="relative aspect-[5/4] w-full">
            <SkeletonBar className="w-full h-full rounded-none" />
          </div>
          <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <SkeletonBar className="h-4 w-3/4" />
              <SkeletonBar className="h-3 w-full" />
              <SkeletonBar className="h-3 w-2/3" />
            </div>
            <div className="pt-3 border-t border-neutral-100 flex items-center justify-between">
              <div className="space-y-1.5">
                <SkeletonBar className="h-5 w-20 rounded-lg" />
                <SkeletonBar className="h-3 w-24 rounded-lg" />
              </div>
              <SkeletonBar className="h-5 w-16 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading details" className="max-w-4xl mx-auto space-y-6 p-4">
      <SkeletonBar className="h-4 w-24" />
      <div className="bg-white border border-neutral-200 rounded-3xl p-6 space-y-5 shadow-xs">
        <SkeletonBar className="w-full h-64 rounded-2xl" />
        <SkeletonBar className="h-7 w-2/3" />
        <SkeletonBar className="h-4 w-1/3" />
        <div className="space-y-2 pt-2">
          <SkeletonBar className="h-3.5 w-full" />
          <SkeletonBar className="h-3.5 w-5/6" />
          <SkeletonBar className="h-3.5 w-2/3" />
        </div>
      </div>
    </div>
  );
}

export function ListSkeleton({ count = 4 }) {
  return (
    <div aria-busy="true" aria-label="Loading list" className="space-y-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-neutral-200 rounded-2xl p-4 flex items-center gap-4 shadow-xs"
        >
          <SkeletonBar className="w-12 h-12 rounded-xl shrink-0" />
          <div className="flex-1 space-y-2">
            <SkeletonBar className="h-4 w-1/2" />
            <SkeletonBar className="h-3 w-1/3" />
          </div>
          <SkeletonBar className="h-6 w-20 rounded-full shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function WalletSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading wallet" className="space-y-6 pb-20">
      <div className="space-y-2">
        <SkeletonBar className="h-9 w-36" />
        <SkeletonBar className="h-4 w-72" />
      </div>
      <div className="bg-black rounded-3xl p-6 sm:p-8 space-y-5">
        <SkeletonBar dark className="h-4 w-28" />
        <SkeletonBar dark className="h-10 w-44" />
        <div className="grid grid-cols-2 gap-4 pt-2">
          <SkeletonBar dark className="h-14 rounded-2xl" />
          <SkeletonBar dark className="h-14 rounded-2xl" />
        </div>
      </div>
      <ListSkeleton count={4} />
    </div>
  );
}
