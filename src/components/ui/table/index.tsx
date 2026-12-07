import React from 'react';

export function TableContainer({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`w-full overflow-x-auto ${className}`}>{children}</div>;
}

export function Table({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <table className={`w-full border-collapse text-left text-[13px] ${className}`}>
      {children}
    </table>
  );
}

export function TableHeader({ children }: { children: React.ReactNode }) {
  return (
    <thead className="border-y border-[#e4e7ec] bg-[#f9fafb] text-[#475467]">
      {children}
    </thead>
  );
}

export function TableBody({ children }: { children: React.ReactNode }) {
  return <tbody className="divide-y divide-[#eaecf0] bg-white">{children}</tbody>;
}

export function TableRow({
  children,
  className = '',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <tr
      onClick={onClick}
      className={`transition-colors hover:bg-[#f9fafb] ${onClick ? 'cursor-pointer' : ''} ${className}`}
    >
      {children}
    </tr>
  );
}

export function TableHead({
  children,
  className = '',
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <th
      scope="col"
      className={`whitespace-nowrap px-4 py-2.5 text-left text-[13px] font-semibold text-[#475467] ${className}`}
    >
      {children}
    </th>
  );
}

export function TableCell({
  children,
  className = '',
  colSpan,
  onClick,
}: {
  children?: React.ReactNode;
  className?: string;
  colSpan?: number;
  onClick?: React.MouseEventHandler<HTMLTableCellElement>;
}) {
  return (
    <td
      colSpan={colSpan}
      onClick={onClick}
      className={`px-4 py-3 align-middle text-[13px] font-normal text-[#1d2939] ${className}`}
    >
      {children}
    </td>
  );
}
