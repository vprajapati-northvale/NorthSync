import React from 'react';

interface NorthSyncLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-7 w-7 rounded-lg', icon: 'h-7 w-7' },
  md: { box: 'h-8 w-8 rounded-lg', icon: 'h-8 w-8' },
  lg: { box: 'h-11 w-11 rounded-xl', icon: 'h-11 w-11' },
  xl: { box: 'h-14 w-14 rounded-2xl', icon: 'h-14 w-14' },
};

const LOGO_SRC = '/assets/aistudio/download__17__6751a5f9.jpg';

export function NorthSyncMark({ className = 'h-5 w-5 rounded-md' }: { className?: string }) {
  return (
    <img
      src={LOGO_SRC}
      alt="NorthSync"
      className={`object-cover bg-white ${className}`}
    />
  );
}

export function NorthSyncLogo({ size = 'md', showWordmark = false, subtitle, className = '' }: NorthSyncLogoProps) {
  const s = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <span
        className={`flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-inset ring-black/10 dark:ring-white/20 ${s.box}`}
      >
        <img
          src={LOGO_SRC}
          alt="NorthSync logo"
          className="h-full w-full object-cover"
        />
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
