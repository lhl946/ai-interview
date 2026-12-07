import React from 'react';

export type BadgeColor = 'brand' | 'success' | 'error' | 'warning' | 'gray';

interface BadgeProps {
  color?: BadgeColor;
  children: React.ReactNode;
  className?: string;
}

const COLOR_STYLES: Record<BadgeColor, string> = {
  brand: 'bg-[#eef2ff] text-[#364ce6] border-[#c7d2fe]',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  error: 'bg-red-50 text-red-700 border-red-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  gray: 'bg-slate-100 text-[#475467] border-slate-200',
};

/**
 * Non-clickable semantic status label (Amei Design System).
 * Never attach click handlers to Badge; use ActionBadge for interactive links.
 */
export function Badge({ color = 'gray', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-[12px] font-medium leading-[18px] ${COLOR_STYLES[color]} ${className}`}
    >
      {children}
    </span>
  );
}
