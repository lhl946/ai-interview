import React from 'react';
import { ArrowRight } from 'lucide-react';

interface ActionBadgeProps {
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

/**
 * Clickable association badge with arrow and hover feedback (Amei Design System).
 */
export function ActionBadge({ onClick, children, className = '', title }: ActionBadgeProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`group inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#d0d5dd] bg-white px-2 py-0.5 text-[12px] font-medium leading-[18px] text-[#344054] transition-colors hover:border-[#465fff] hover:bg-[#eef2ff] hover:text-[#465fff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#465fff]/30 ${className}`}
    >
      <span>{children}</span>
      <ArrowRight className="h-3 w-3 shrink-0 text-[#98a2b3] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#465fff]" />
    </button>
  );
}
