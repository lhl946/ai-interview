import React from 'react';

export type TableActionVariant = 'default' | 'primary' | 'danger' | 'warning';

interface TableActionButtonProps {
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  variant?: TableActionVariant;
  disabled?: boolean;
  title?: string;
}

const VARIANT_CLASSES: Record<TableActionVariant, string> = {
  default:
    'text-[#344054] hover:bg-slate-100 hover:text-[#101828]',
  primary:
    'text-[#465fff] hover:bg-[#eef2ff] hover:text-[#364ce6]',
  warning:
    'text-amber-700 hover:bg-amber-50 hover:text-amber-800',
  danger:
    'text-red-600 hover:bg-red-50 hover:text-red-700',
};

export function TableActionButton({
  onClick,
  children,
  variant = 'default',
  disabled = false,
  title,
}: TableActionButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[12.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#465fff]/30 disabled:opacity-45 ${VARIANT_CLASSES[variant]}`}
    >
      {children}
    </button>
  );
}
