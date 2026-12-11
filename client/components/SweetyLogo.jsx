import { cn } from '@/lib/utils.js';

export function SweetyMark({ className = 'h-8 w-8', light = false }) {
  const ribbonColor = light ? '#FFFFFF' : '#063D36';
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <path
        d="M44 17H28.5C21.6 17 17 21.3 17 27.2C17 31.8 19.7 35 23.8 36.8L25.4 31.6C23.5 30.6 22.4 29 22.4 27C22.4 24.3 24.6 22.4 28.4 22.4H39.8C42.2 22.4 44 20.6 44 18.2V17Z"
        fill={ribbonColor}
      />
      <path
        d="M20 47H35.5C42.4 47 47 42.7 47 36.8C47 32.2 44.3 29 40.2 27.2L38.6 32.4C40.5 33.4 41.6 35 41.6 37C41.6 39.7 39.4 41.6 35.6 41.6H24.2C21.8 41.6 20 43.4 20 45.8V47Z"
        fill={ribbonColor}
      />
      <path
        d="M32 23.5C32 23.5 26.8 30.2 26.8 34C26.8 36.9 29.1 39.2 32 39.2C34.9 39.2 37.2 36.9 37.2 34C37.2 30.2 32 23.5 32 23.5Z"
        fill="#31D7C6"
      />
    </svg>
  );
}

export function SweetyLockup({ light = false, compact = false, className = '' }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <SweetyMark light={light} className={compact ? 'h-8 w-8' : 'h-9 w-9'} />
      <span className="grid leading-none">
        <span
          className={cn(
            'text-sm font-bold uppercase tracking-[0.14em]',
            light ? 'text-white' : 'text-[#063D36]'
          )}
        >
          Sweety
        </span>
        <span
          className={cn(
            'mt-0.5 text-[9px] font-bold uppercase tracking-[0.34em]',
            light ? 'text-[#31D7C6]' : 'text-[#1E8C84]'
          )}
        >
          Clinical
        </span>
      </span>
    </span>
  );
}
