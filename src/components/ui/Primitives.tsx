import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { X, Loader2 } from 'lucide-react';
import { cn, GATE_STATUS_META, LEAVE_STATUS_META } from '../../lib/utils';
import type { GateStatus, LeaveStatus } from '../../lib/types';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'gold' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}) {
  const variants = {
    primary: 'bg-[#243B64] text-white hover:bg-[#1B2D4D] border border-[#243B64]',
    secondary: 'bg-white text-[#30343B] hover:bg-[#F2F3F5] border border-[#D8D2C6]',
    gold: 'bg-[#C6A66B] text-[#1B2D4D] hover:bg-[#B8975A] border border-[#C6A66B]',
    danger: 'bg-[#9B2C2C] text-white hover:bg-[#822424] border border-[#9B2C2C]',
    ghost: 'bg-transparent text-[#243B64] hover:bg-[#EDF1F7] border border-transparent',
  };
  const sizes = {
    sm: 'px-3 py-1.5 text-xs min-h-[34px]',
    md: 'px-4 py-2 text-sm min-h-[40px]',
    lg: 'px-6 py-2.5 text-sm min-h-[44px]',
  };
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#243B64] disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}

export function FieldLabel({ htmlFor, children, required }: { htmlFor?: string; children: ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-xs font-medium text-[#30343B]">
      {children}
      {required && <span className="ml-1 text-[#9B2C2C]">*</span>}
    </label>
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        'w-full rounded-lg border border-[#D8D2C6] bg-white px-3.5 py-2 text-sm text-[#30343B] placeholder:text-[#8E95A2] focus:border-[#243B64] focus:outline-none focus:ring-2 focus:ring-[#243B64]/15 min-h-[42px] disabled:bg-[#F2F3F5] disabled:text-[#5C6370]',
        className,
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        'w-full rounded-lg border border-[#D8D2C6] bg-white px-3.5 py-2 text-sm text-[#30343B] focus:border-[#243B64] focus:outline-none focus:ring-2 focus:ring-[#243B64]/15 min-h-[42px] disabled:bg-[#F2F3F5]',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        'w-full rounded-lg border border-[#D8D2C6] bg-white px-3.5 py-2.5 text-sm text-[#30343B] placeholder:text-[#8E95A2] focus:border-[#243B64] focus:outline-none focus:ring-2 focus:ring-[#243B64]/15',
        className,
      )}
      {...props}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('rounded-xl border border-[#E5DFD3] bg-white', className)}>
      {children}
    </div>
  );
}

export function LeaveStatusBadge({ status }: { status: LeaveStatus }) {
  const meta = LEAVE_STATUS_META[status] || { label: status, className: 'text-[#5C6370] bg-[#F2F3F5]' };
  return (
    <span className={cn('inline-block rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap', meta.className)}>
      {meta.label}
    </span>
  );
}

export function GateStatusBadge({ status }: { status: GateStatus }) {
  const meta = GATE_STATUS_META[status] || { label: status, className: 'text-[#5C6370] bg-[#F2F3F5]' };
  return (
    <span className={cn('inline-block rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap', meta.className)}>
      {meta.label}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#1B2D4D]/55 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className={cn('flex max-h-[92vh] w-full flex-col rounded-xl border border-[#E5DFD3] bg-white shadow-lg', maxWidth)}>
        <div className="flex items-start justify-between gap-4 border-b border-[#EAE4D9] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[#243B64]">{title}</h2>
            {subtitle && <p className="mt-0.5 text-xs text-[#5C6370]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#5C6370] hover:bg-[#F2F3F5] hover:text-[#243B64] cursor-pointer"
            aria-label="Tutup dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Konfirmasi',
  variant = 'primary',
  loading = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: 'primary' | 'danger' | 'gold';
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <p className="text-sm leading-relaxed text-[#5C6370]">{description}</p>
      <div className="mt-6 flex items-center justify-end gap-2.5">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          Batal
        </Button>
        <Button variant={variant} onClick={onConfirm} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5F0E6] text-[#243B64]">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#243B64]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[#5C6370]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 6 }: { rows?: number; cols?: number }) {
  return (
    <div className="divide-y divide-[#EFEAE0]">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="grid gap-4 px-5 py-3.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, j) => (
            <div key={j} className="h-4 animate-pulse rounded bg-[#EFEAE0]" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#243B64]">{title}</h1>
        {description && <p className="mt-1 text-sm text-[#5C6370]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
    </div>
  );
}
