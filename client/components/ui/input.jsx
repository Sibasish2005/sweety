import * as React from 'react';
import { cn } from '@/lib/utils.js';

export const Input = React.forwardRef(function Input({ className, type = 'text', ...props }, ref) {
  return (
    <input
      ref={ref}
      type={type}
      className={cn(
        'flex h-10 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-2xs transition-colors placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-700 focus-visible:border-cyan-700 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-[#B91C1C] aria-[invalid=true]:focus-visible:ring-[#B91C1C]',
        className
      )}
      {...props}
    />
  );
});
