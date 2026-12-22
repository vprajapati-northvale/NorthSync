import React from 'react';

interface NorthSyncLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', icon: 'h-4 w-4' },
  md: { box: 'h-8 w-8 rounded-lg', icon: 'h-5 w-5' },
  lg: { box: 'h-10 w-10 rounded-xl', icon: 'h-6 w-6' },
  xl: { box: 'h-12 w-12 rounded-2xl', icon: 'h-7 w-7' },
};

/**
 * Minimalist geometric mark for NorthSync:
 * Two synchronized planes forming an abstract "N" and north-pointing compass vector,
 * anchored by a mint north-star dot signifying real-time multi-company alignment.
 */
export function NorthSyncMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Left ascending north pillar */}
      <path
        d="M8.5 23.5V10.5C8.5 9.12 10.17 8.43 11.14 9.41L20.86 19.19"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right synchronized ascending pillar pointing north */}
      <path
        d="M23.5 8.5V21.5C23.5 22.88 21.83 23.57 20.86 22.59L16 17.7"
        stroke="currentColor"
        strokeOpacity="0.82"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* North star sync dot */}
      <circle cx="23.5" cy="8.5" r="2.6" fill="#5EEAD4" />
    </svg>
  );
}

export function NorthSyncLogo({ size = 'md', showWordmark = false, subtitle, className = '' }: NorthSyncLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`flex shrink-0 items-center justify-center bg-[#624CD4] text-white shadow-sm ring-1 ring-inset ring-white/15 ${s.box}`}
      >
        <NorthSyncMark className={s.icon} />
      </span>
      {showWordmark && (
        <div className="min-w-0 leading-tight">
          <span className="block font-display text-[15px] font-bold tracking-tight text-[#171923] dark:text-[#EEF0F4] whitespace-nowrap">
            NorthSync
          </span>
          {subtitle && (
            <span className="block text-[11px] font-medium text-[#7B8396] dark:text-[#8E96AA] whitespace-nowrap">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
