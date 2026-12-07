import type { ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AssetStatus,
  ContractStatus,
  SlaState,
  TicketPriority,
  TicketStatus,
  UserRole,
} from '../../../shared/enums.ts';
import type { PaginationMeta } from '../../../shared/envelope.ts';
import {
  PRIORITY_LABELS,
  ROLE_LABELS,
  SLA_STATE_LABELS,
  STATUS_LABELS,
} from '../../lib/formatters.ts';

const TICKET_STATUS_STYLE: Record<TicketStatus, string> = {
  NEW: 'bg-blue-50 text-blue-700 border-blue-200',
  OPEN: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING_CLIENT: 'bg-slate-100 text-slate-700 border-slate-300',
  PENDING_THIRD_PARTY: 'bg-slate-100 text-slate-700 border-slate-300',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CLOSED: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function TicketStatusTag({ status }: { status: TicketStatus }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${TICKET_STATUS_STYLE[status]}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

const PRIORITY_STYLE: Record<TicketPriority, { cls: string; dot: string }> = {
  CRITICAL: { cls: 'text-rose-700 bg-rose-50 border-rose-200', dot: 'bg-rose-600' },
  HIGH: { cls: 'text-orange-700 bg-orange-50 border-orange-200', dot: 'bg-orange-500' },
  MEDIUM: { cls: 'text-amber-800 bg-amber-50 border-amber-200', dot: 'bg-amber-500' },
  LOW: { cls: 'text-slate-600 bg-slate-50 border-slate-200', dot: 'bg-slate-400' },
};

export function PriorityTag({ priority }: { priority: TicketPriority }) {
  const cfg = PRIORITY_STYLE[priority];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-medium rounded-md border ${cfg.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-xs ${cfg.dot}`} />
      {PRIORITY_LABELS[priority]}
    </span>
  );
}

const SLA_STYLE: Record<SlaState, { cls: string; Icon: typeof Clock }> = {
  ON_TRACK: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', Icon: Clock },
  AT_RISK: { cls: 'text-amber-800 bg-amber-50 border-amber-200', Icon: AlertTriangle },
  OVERDUE: { cls: 'text-rose-700 bg-rose-50 border-rose-200', Icon: XCircle },
  MET: { cls: 'text-emerald-700 bg-emerald-50 border-emerald-200', Icon: CheckCircle2 },
  BREACHED: { cls: 'text-rose-700 bg-rose-50 border-rose-200', Icon: XCircle },
};

export function SlaStateTag({ state }: { state: SlaState }) {
  const { cls, Icon } = SLA_STYLE[state];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-md border ${cls}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      {SLA_STATE_LABELS[state]}
    </span>
  );
}

export function ContractStatusTag({ status }: { status: ContractStatus }) {
  const styles: Record<ContractStatus, string> = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    DRAFT: 'bg-slate-100 text-slate-700 border-slate-300',
    EXPIRED: 'bg-amber-50 text-amber-800 border-amber-200',
    INACTIVE: 'bg-slate-100 text-slate-500 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${styles[status]}`}>
      {status}
    </span>
  );
}

export function AssetStatusTag({ status }: { status: AssetStatus }) {
  const styles: Record<AssetStatus, string> = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MAINTENANCE: 'bg-amber-50 text-amber-800 border-amber-200',
    RETIRED: 'bg-slate-100 text-slate-500 border-slate-200',
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border ${styles[status]}`}>
      {status}
    </span>
  );
}

export function RoleTag({ role }: { role: UserRole }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border border-slate-200 bg-slate-50 text-slate-700">
      {ROLE_LABELS[role]}
    </span>
  );
}

export function PaginationControls({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta | null;
  onPageChange: (page: number) => void;
}) {
  if (!meta || meta.total === 0) return null;
  const start = (meta.page - 1) * meta.pageSize + 1;
  const end = Math.min(meta.page * meta.pageSize, meta.total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600">
      <div className="tabular-nums">
        Showing <span className="font-medium text-slate-900">{start}</span>–
        <span className="font-medium text-slate-900">{end}</span> of{' '}
        <span className="font-medium text-slate-900">{meta.total}</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Previous
        </button>
        <span className="tabular-nums font-medium text-slate-700">
          Page {meta.page} of {Math.max(1, meta.totalPages)}
        </span>
        <button
          type="button"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
          className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-slate-700 font-medium hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Next
        </button>
      </div>
    </div>
  );
}

export function AlertBanner({
  variant = 'info',
  title,
  children,
}: {
  variant?: 'info' | 'warning' | 'error' | 'success';
  title?: string;
  children: ReactNode;
}) {
  const styles = {
    info: 'bg-blue-50 border-blue-200 text-blue-900',
    warning: 'bg-amber-50 border-amber-200 text-amber-900',
    error: 'bg-rose-50 border-rose-200 text-rose-900',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  };
  const Icon = variant === 'error' ? XCircle : variant === 'warning' ? AlertTriangle : variant === 'success' ? CheckCircle2 : Info;

  return (
    <div className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${styles[variant]}`}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="py-12 px-6 text-center bg-white border border-slate-200 rounded-lg">
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidthClass?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full ${maxWidthClass} bg-white rounded-lg border border-slate-200 shadow-lg max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-base font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
