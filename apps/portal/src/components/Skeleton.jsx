import React from 'react';

export function PortalSkeletonBar({ className = '' }) {
  return (
    <div aria-hidden="true" className={`animate-pulse bg-slate-200/80 rounded-lg ${className}`} />
  );
}

export function PortalDetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading case file" className="space-y-6 p-4">
      <PortalSkeletonBar className="h-4 w-28" />
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <PortalSkeletonBar className="h-6 w-1/2" />
        <PortalSkeletonBar className="h-4 w-1/3" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <PortalSkeletonBar className="h-28 rounded-xl" />
          <PortalSkeletonBar className="h-28 rounded-xl" />
        </div>
        <PortalSkeletonBar className="h-20 rounded-xl" />
      </div>
    </div>
  );
}
