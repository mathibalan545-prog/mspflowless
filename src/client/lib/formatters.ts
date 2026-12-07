import type { SlaState, TicketPriority, TicketStatus, UserRole } from '../../shared/enums.ts';

export function formatMinutes(totalMinutes: number | null | undefined): string {
  if (totalMinutes === null || totalMinutes === undefined) return '—';
  const sign = totalMinutes < 0 ? '-' : '';
  const abs = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  if (hours === 0) return `${sign}${mins}m`;
  if (mins === 0) return `${sign}${hours}h`;
  return `${sign}${hours}h ${mins}m`;
}

export function formatHoursDecimal(totalMinutes: number): string {
  return `${(totalMinutes / 60).toFixed(1)}h`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const d = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export const ROLE_LABELS: Record<UserRole, string> = {
  MSP_OWNER: 'MSP Owner',
  MANAGER: 'Operations Manager',
  TECHNICIAN: 'Technician',
  CLIENT_ADMIN: 'Client Admin',
  CLIENT_REQUESTER: 'Client Requester',
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  NEW: 'New',
  OPEN: 'Open',
  IN_PROGRESS: 'In Progress',
  PENDING_CLIENT: 'Pending Client',
  PENDING_THIRD_PARTY: 'Pending 3rd Party',
  RESOLVED: 'Resolved',
  CLOSED: 'Closed',
};

export const PRIORITY_LABELS: Record<TicketPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  CRITICAL: 'Critical',
};

export const SLA_STATE_LABELS: Record<SlaState, string> = {
  ON_TRACK: 'On Track',
  AT_RISK: 'At Risk',
  OVERDUE: 'Overdue',
  MET: 'Met',
  BREACHED: 'Breached',
};

export function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function monthStartIsoDate(): string {
  return `${new Date().toISOString().slice(0, 7)}-01`;
}

export function currentPeriodMonth(): string {
  return new Date().toISOString().slice(0, 7);
}
