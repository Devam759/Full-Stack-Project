import React from 'react';
import { ArrowRight } from 'lucide-react';

export function AuthShell({ children }) {
  return (
    <div className="h-[calc(100dvh-4rem)] overflow-hidden lg:h-auto lg:min-h-[calc(100dvh-4rem)] lg:overflow-visible w-full grid grid-cols-1 lg:grid-cols-[1fr_500px] bg-white">
      {/* Left Geometric Motion Graphics Panel (Desktop) */}
      <div
        aria-hidden="true"
        className="hidden lg:flex relative overflow-hidden bg-black text-white flex-col justify-between p-12 xl:p-16 border-r border-neutral-800"
      >
        {/* Animated Concentric Segmented Arcs (Right half clipped at panel edge) */}
        <svg
          viewBox="0 0 800 800"
          className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-[760px] h-[760px] xl:w-[880px] xl:h-[880px]"
        >
          {/* Subtle architectural ring tracks */}
          <circle cx="400" cy="400" r="140" fill="none" stroke="#1a1a1a" strokeWidth="1.5" />
          <circle cx="400" cy="400" r="220" fill="none" stroke="#1a1a1a" strokeWidth="1.5" />
          <circle cx="400" cy="400" r="300" fill="none" stroke="#1a1a1a" strokeWidth="1.5" />
          <circle cx="400" cy="400" r="380" fill="none" stroke="#1a1a1a" strokeWidth="1.5" />

          {/* Outer rotating segmented ring */}
          <g className="animate-orbit-slow" style={{ transformOrigin: '400px 400px' }}>
            <circle
              cx="400"
              cy="400"
              r="340"
              fill="none"
              stroke="#141414"
              strokeWidth="76"
              strokeDasharray="160 120 90 140"
            />
            <circle
              cx="400"
              cy="400"
              r="340"
              fill="none"
              stroke="#262626"
              strokeWidth="76"
              strokeDasharray="140 880"
              strokeDashoffset="-40"
            />
            <circle
              cx="400"
              cy="400"
              r="340"
              fill="none"
              stroke="#ffffff"
              strokeWidth="76"
              strokeDasharray="96 924"
              strokeDashoffset="-420"
            />
          </g>

          {/* Middle counter-rotating segmented ring */}
          <g className="animate-orbit-reverse" style={{ transformOrigin: '400px 400px' }}>
            <circle
              cx="400"
              cy="400"
              r="260"
              fill="none"
              stroke="#171717"
              strokeWidth="74"
              strokeDasharray="120 80 140 90"
            />
            <circle
              cx="400"
              cy="400"
              r="260"
              fill="none"
              stroke="#05944f"
              strokeWidth="74"
              strokeDasharray="120 740"
              strokeDashoffset="-120"
            />
            <circle
              cx="400"
              cy="400"
              r="260"
              fill="none"
              stroke="#333333"
              strokeWidth="74"
              strokeDasharray="130 730"
              strokeDashoffset="-440"
            />
          </g>

          {/* Inner rotating segmented ring */}
          <g className="animate-orbit-slow" style={{ transformOrigin: '400px 400px' }}>
            <circle
              cx="400"
              cy="400"
              r="180"
              fill="none"
              stroke="#121212"
              strokeWidth="72"
              strokeDasharray="85 70"
            />
            <circle
              cx="400"
              cy="400"
              r="180"
              fill="none"
              stroke="#facc15"
              strokeWidth="72"
              strokeDasharray="68 572"
              strokeDashoffset="-190"
            />
            <circle
              cx="400"
              cy="400"
              r="180"
              fill="none"
              stroke="#262626"
              strokeWidth="72"
              strokeDasharray="105 535"
              strokeDashoffset="-360"
            />
          </g>
        </svg>

        {/* Editorial Headline Copy */}
        <div className="relative z-10 max-w-md space-y-5 pt-6">
          <h2 className="text-4xl xl:text-5xl font-heading font-black tracking-tight leading-[1.1] text-white">
            Borrow smarter, share locally with neighbors.
          </h2>
          <p className="text-base text-neutral-400 leading-relaxed max-w-sm">
            Verified community circles, escrow-protected demo deposits, and instant 4-digit handover
            PINs.
          </p>
          <div className="pt-2 inline-flex items-center gap-2 text-sm font-bold text-white border-b border-white/40 pb-1">
            <span>Trusted neighborhood lending</span>
            <ArrowRight className="w-4 h-4 text-white" />
          </div>
        </div>

        <div className="relative z-10 text-xs text-neutral-500 font-medium">
          BorrowLoop · Demo money mode
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="flex flex-col justify-center items-center px-4 py-3 sm:px-12 lg:py-10 bg-white">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

export default AuthShell;
