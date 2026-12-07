import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface HelpTipProps {
  content: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

/**
 * Compact "?" help trigger that reveals explanatory copy in a hover/focus popover,
 * keeping card headers clean and uncluttered.
 */
export function HelpTip({ content, align = 'left', className = '' }: HelpTipProps) {
  const [open, setOpen] = useState(false);

  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        aria-label="查看说明"
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#98a2b3] transition-colors hover:bg-[#f2f4f7] hover:text-[#465fff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#465fff]/30"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute top-full z-50 mt-1.5 w-72 rounded-lg border border-[#e4e7ec] bg-white px-3 py-2.5 text-left text-[12px] font-normal leading-5 text-[#475467] shadow-lg ${alignClass}`}
        >
          {content}
        </div>
      )}
    </span>
  );
}
