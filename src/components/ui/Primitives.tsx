import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Info,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { SeverityLevel } from '../../types/osint';

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const SEVERITY_META: Record<
  SeverityLevel,
  { label: string; textClass: string; borderClass: string; bgClass: string; barClass: string }
> = {
  critical: {
    label: 'Critical',
    textClass: 'text-[#FF654F]',
    borderClass: 'border-[#FF654F]/45',
    bgClass: 'bg-[#FF654F]/12',
    barClass: 'bg-[#FF654F]',
  },
  high: {
    label: 'High',
    textClass: 'text-[#FFB547]',
    borderClass: 'border-[#FFB547]/45',
    bgClass: 'bg-[#FFB547]/12',
    barClass: 'bg-[#FFB547]',
  },
  medium: {
    label: 'Medium',
    textClass: 'text-[#C7FF35]',
    borderClass: 'border-[#C7FF35]/45',
    bgClass: 'bg-[#C7FF35]/10',
    barClass: 'bg-[#C7FF35]',
  },
  low: {
    label: 'Low',
    textClass: 'text-[#D6D8CE]',
    borderClass: 'border-[#A5A79B]/40',
    bgClass: 'bg-[#24251F]',
    barClass: 'bg-[#A5A79B]',
  },
  info: {
    label: 'Info',
    textClass: 'text-[#A5A79B]',
    borderClass: 'border-[#383A30]',
    bgClass: 'bg-[#141511]',
    barClass: 'bg-[#76786D]',
  },
};

export function getSeverityMeta(severity: SeverityLevel) {
  return SEVERITY_META[severity];
}

export const SeverityTag: React.FC<{ severity: SeverityLevel }> = ({ severity }) => {
  const meta = SEVERITY_META[severity];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-[0.09em] rounded-[3px] border whitespace-nowrap shrink-0 ${meta.textClass} ${meta.borderClass} ${meta.bgClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-[1px] ${meta.barClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
};

export const Tooltip: React.FC<{
  content: string;
  children: React.ReactNode;
}> = ({ content, children }) => {
  const [open, setOpen] = useState(false);

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-64 rounded-[4px] border border-[#4E5144] bg-[#24251F] px-3 py-2 text-xs leading-relaxed text-[#F4F4E9]"
        >
          {content}
        </span>
      )}
    </span>
  );
};

export const DemoNoticeStrip: React.FC<{
  context?: string;
  compact?: boolean;
}> = ({ context, compact = false }) => {
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#383A30] border-l-2 border-l-[#C7FF35] bg-[#191A16] ${
        compact ? 'px-3.5 py-2 text-xs' : 'px-4 py-2.5 text-xs'
      }`}
    >
      <div className="flex items-center gap-2.5 text-[#A5A79B]">
        <Info className="w-4 h-4 text-[#C7FF35] shrink-0" />
        <span>
          <strong className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C7FF35]">
            DEMO SAMPLE DATA
          </strong>
          <span className="mx-2 text-[#4E5144]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#D6D8CE]">
            {context ??
              'All domains, DNS records, certificates, and exposure scores shown here are illustrative sample records pending NitroStack MCP server connection.'}
          </span>
        </span>
      </div>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#C7FF35] border border-[#C7FF35]/35 bg-[#10110E] px-2 py-0.5 rounded-[2px] whitespace-nowrap shrink-0">
        PASSIVE OSINT SIMULATION
      </span>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, title, description, actionLabel, onAction }) => {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 rounded-[4px] border border-[#383A30] bg-[#191A16]">
      <div className="w-10 h-10 rounded-[4px] border border-[#383A30] bg-[#24251F] flex items-center justify-center text-[#C7FF35] mb-3.5">
        {icon}
      </div>
      <h3 className="text-sm font-display font-semibold text-[#F4F4E9]">{title}</h3>
      <p className="mt-1.5 text-xs text-[#A5A79B] max-w-md leading-relaxed">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2 text-xs font-semibold rounded-[4px] bg-[#C7FF35] text-[#10110E] hover:bg-[#D7FF6B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
}> = ({ title = 'Unable to load workspace data', message, onRetry }) => {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[4px] border border-[#FF654F]/45 border-l-2 border-l-[#FF654F] bg-[#191A16] p-4"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#FF654F] shrink-0 mt-0.5" />
        <div>
          <h3 className="text-sm font-display font-semibold text-[#F4F4E9]">{title}</h3>
          <p className="mt-1 text-xs text-[#A5A79B]">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-[4px] border border-[#FF654F]/50 bg-[#FF654F]/12 text-[#FF654F] hover:bg-[#FF654F] hover:text-[#10110E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry Request
        </button>
      )}
    </div>
  );
};

export const TableSkeleton: React.FC<{ rows?: number }> = ({ rows = 5 }) => {
  return (
    <div className="rounded-[4px] border border-[#383A30] bg-[#191A16] overflow-hidden">
      <div className="h-10 border-b border-[#383A30] bg-[#24251F] px-4 flex items-center gap-6">
        <div className="h-2.5 w-28 rounded-[2px] bg-[#383A30] animate-pulse" />
        <div className="h-2.5 w-24 rounded-[2px] bg-[#383A30] animate-pulse" />
        <div className="h-2.5 w-20 rounded-[2px] bg-[#383A30] animate-pulse ml-auto" />
      </div>
      <div className="divide-y divide-[#383A30]/70">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-11 px-4 flex items-center gap-6">
            <div className="h-3 w-44 rounded-[2px] bg-[#24251F] animate-pulse" />
            <div className="h-3 w-24 rounded-[2px] bg-[#24251F] animate-pulse" />
            <div className="h-3 w-32 rounded-[2px] bg-[#24251F] animate-pulse hidden sm:block" />
            <div className="h-3 w-16 rounded-[2px] bg-[#24251F] animate-pulse ml-auto" />
          </div>
        ))}
      </div>
    </div>
  );
};

export const MetricCard: React.FC<{
  label: string;
  value: string | number;
  detail: string;
  tooltip?: string;
  accent?: boolean;
}> = ({ label, value, detail, tooltip, accent = false }) => {
  return (
    <div
      className={`rounded-[4px] border border-[#383A30] bg-[#191A16] p-4 flex flex-col justify-between transition-colors hover:border-[#4E5144] ${
        accent ? 'border-t-2 border-t-[#C7FF35]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-medium uppercase tracking-[0.13em] text-[#A5A79B]">
          {label}
        </span>
        {tooltip && (
          <Tooltip content={tooltip}>
            <button
              type="button"
              aria-label={`More info about ${label}`}
              className="text-[#A5A79B] hover:text-[#C7FF35] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C7FF35] rounded-[2px] cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </Tooltip>
        )}
      </div>
      <div
        className={`mt-3 text-3xl font-display font-bold tracking-tight tabular-nums leading-none ${
          accent ? 'text-[#C7FF35]' : 'text-[#F4F4E9]'
        }`}
      >
        {value}
      </div>
      <div className="mt-2.5 text-xs text-[#A5A79B] truncate">{detail}</div>
    </div>
  );
};

export type SortDirection = 'asc' | 'desc';

export const SortableHeader: React.FC<{
  label: string;
  active: boolean;
  direction: SortDirection;
  onSort: () => void;
  align?: 'left' | 'right';
}> = ({ label, active, direction, onSort, align = 'left' }) => {
  return (
    <button
      type="button"
      onClick={onSort}
      className={`inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors whitespace-nowrap cursor-pointer ${
        align === 'right' ? 'flex-row-reverse' : ''
      } ${active ? 'text-[#C7FF35]' : 'text-[#A5A79B] hover:text-[#F4F4E9]'}`}
    >
      <span>{label}</span>
      {active ? (
        direction === 'asc' ? (
          <ArrowUp className="w-3 h-3" />
        ) : (
          <ArrowDown className="w-3 h-3" />
        )
      ) : (
        <ArrowUpDown className="w-3 h-3 opacity-50" />
      )}
    </button>
  );
};

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#10110E]/85 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="w-full max-w-md rounded-[4px] border border-[#383A30] bg-[#191A16] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`w-8 h-8 rounded-[4px] border flex items-center justify-center shrink-0 ${
                destructive
                  ? 'border-[#FF654F]/45 bg-[#FF654F]/12 text-[#FF654F]'
                  : 'border-[#C7FF35]/45 bg-[#C7FF35]/12 text-[#C7FF35]'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <h2 id="confirm-dialog-title" className="text-sm font-display font-semibold text-[#F4F4E9]">
                {title}
              </h2>
              <p className="mt-1.5 text-xs text-[#A5A79B] leading-relaxed">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="p-1 rounded-[3px] text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#383A30]">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-[4px] border border-[#383A30] text-xs font-medium text-[#A5A79B] hover:text-[#F4F4E9] hover:bg-[#24251F] transition-colors cursor-pointer"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`px-4 py-2 rounded-[4px] text-xs font-semibold transition-colors cursor-pointer ${
              destructive
                ? 'bg-[#FF654F] text-[#10110E] hover:bg-[#FF7F6D]'
                : 'bg-[#C7FF35] text-[#10110E] hover:bg-[#D7FF6B]'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
