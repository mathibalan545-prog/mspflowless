import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError } from '../lib/api-client.ts';
import {
  formatDateTime,
  formatHoursDecimal,
  formatMinutes,
  STATUS_LABELS,
} from '../lib/formatters.ts';
import { AlertBanner, PriorityTag, SlaStateTag, TicketStatusTag } from '../components/ui/Badges.tsx';
import type { SlaState, TicketPriority, TicketStatus } from '../../shared/enums.ts';

interface DashboardData {
  totalOpenTickets: number;
  unassignedCount?: number;
  myAssignedCount?: number;
  unreadNotifications: number;
  slaClockMode: string;
  ticketsByStatus: Record<TicketStatus, number>;
  ticketsByPriority: Record<TicketPriority, number>;
  atRiskAndOverdueTickets: Array<{
    id: string;
    reference: string;
    subject: string;
    priority: TicketPriority;
    status: TicketStatus;
    clientName: string;
    assigneeName: string | null;
    slaState: SlaState;
    resolutionDueAt: string | null;
    resolutionRemainingMinutes: number | null;
  }>;
  technicianWorkload: Array<{
    technicianId: string;
    name: string;
    role: string;
    openCount: number;
    criticalOrHighCount: number;
  }>;
  contractAlerts: Array<{
    contractId: string;
    contractName: string;
    clientId: string;
    clientName: string;
    includedMinutes: number;
    consumedMinutes: number;
    remainingMinutes: number;
    overageMinutes: number;
    usagePercent: number;
    warningThresholdPercent: number;
    isWarningTriggered: boolean;
    isOverLimit: boolean;
  }>;
  recentNotifications: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    entityType: string | null;
    entityId: string | null;
    readAt: string | null;
    createdAt: string;
  }>;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiClient
      .get<DashboardData>('/dashboard/summary')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Failed to load dashboard');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-48 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <AlertBanner variant="error">{error ?? 'Dashboard data unavailable'}</AlertBanner>;
  }

  const isStaff = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER' || user?.role === 'TECHNICIAN';
  const statusChartData = (Object.keys(data.ticketsByStatus) as TicketStatus[]).map((status) => ({
    name: STATUS_LABELS[status],
    count: data.ticketsByStatus[status],
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Service Operations Dashboard</h1>
          <p className="text-sm text-slate-500">
            SLA indicators track elapsed clock time from ticket creation (MVP 24/7 clock without pause rules).
          </p>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Open Tickets</div>
          <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">
            {data.totalOpenTickets}
          </div>
          <div className="mt-1 text-xs text-slate-500">Excluding resolved &amp; closed</div>
        </div>

        {isStaff ? (
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Unassigned Queue</div>
            <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">
              {data.unassignedCount ?? 0}
            </div>
            <div className="mt-1 text-xs text-slate-500">Awaiting technician assignment</div>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Resolved Tickets</div>
            <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">
              {data.ticketsByStatus.RESOLVED + data.ticketsByStatus.CLOSED}
            </div>
            <div className="mt-1 text-xs text-slate-500">Completed requests</div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {isStaff ? 'Assigned To Me' : 'Critical / High Open'}
          </div>
          <div className="mt-2 text-3xl font-semibold text-slate-900 tabular-nums">
            {isStaff
              ? data.myAssignedCount ?? 0
              : data.ticketsByPriority.CRITICAL + data.ticketsByPriority.HIGH}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {isStaff ? 'Active tickets in your queue' : 'High urgency open issues'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">SLA At Risk / Overdue</div>
          <div className="mt-2 text-3xl font-semibold text-rose-700 tabular-nums">
            {data.atRiskAndOverdueTickets.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">At-risk threshold 80% elapsed</div>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Tickets by Status</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Recent Notifications</h2>
            <Link to="/notifications" className="text-xs font-medium text-blue-600 hover:underline">
              View all
            </Link>
          </div>
          {data.recentNotifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">No notifications yet.</p>
          ) : (
            <div className="divide-y divide-slate-200">
              {data.recentNotifications.map((n) => (
                <div key={n.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm ${n.readAt ? 'text-slate-700' : 'font-semibold text-slate-900'}`}>
                      {n.title}
                    </span>
                    {!n.readAt && <span className="w-2 h-2 rounded-xs bg-blue-600 shrink-0" />}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                  <p className="text-[11px] text-slate-400 mt-1">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SLA Attention Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">SLA At-Risk &amp; Overdue Tickets</h2>
          <Link to="/tickets" className="text-xs font-medium text-blue-600 hover:underline">
            Open ticket queue
          </Link>
        </div>
        {data.atRiskAndOverdueTickets.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">All open tickets are currently on track.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Reference</th>
                  <th className="py-2.5 px-4">Subject</th>
                  <th className="py-2.5 px-4">Client</th>
                  <th className="py-2.5 px-4">Priority</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">SLA State</th>
                  <th className="py-2.5 px-4">Remaining</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {data.atRiskAndOverdueTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono-tabular font-medium text-blue-600">
                      <Link to={`/tickets/${t.id}`} className="hover:underline">
                        {t.reference}
                      </Link>
                    </td>
                    <td className="py-2.5 px-4 text-slate-900 max-w-xs truncate">{t.subject}</td>
                    <td className="py-2.5 px-4 text-slate-600">{t.clientName}</td>
                    <td className="py-2.5 px-4">
                      <PriorityTag priority={t.priority} />
                    </td>
                    <td className="py-2.5 px-4">
                      <TicketStatusTag status={t.status} />
                    </td>
                    <td className="py-2.5 px-4">
                      <SlaStateTag state={t.slaState} />
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-700">
                      {t.resolutionRemainingMinutes === null
                        ? '—'
                        : t.resolutionRemainingMinutes < 0
                          ? `Overdue ${formatMinutes(Math.abs(t.resolutionRemainingMinutes))}`
                          : formatMinutes(t.resolutionRemainingMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Workload & Contract Usage */}
      {(isStaff || data.contractAlerts.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {isStaff && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">Technician Open Workload</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="py-2.5 px-4">Staff Member</th>
                      <th className="py-2.5 px-4 text-right">Open</th>
                      <th className="py-2.5 px-4 text-right">High / Critical</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {data.technicianWorkload.map((w) => (
                      <tr key={w.technicianId}>
                        <td className="py-2.5 px-4 font-medium text-slate-900">{w.name}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                          {w.openCount}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-700">
                          {w.criticalOrHighCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {data.contractAlerts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-base font-semibold text-slate-900">Monthly Contract Usage</h2>
                <Link to="/contracts" className="text-xs font-medium text-blue-600 hover:underline">
                  Manage contracts
                </Link>
              </div>
              <div className="divide-y divide-slate-200">
                {data.contractAlerts.map((c) => {
                  const barPct = Math.min(100, c.usagePercent);
                  const barColor = c.isOverLimit
                    ? 'bg-rose-600'
                    : c.isWarningTriggered
                      ? 'bg-amber-500'
                      : 'bg-blue-600';

                  return (
                    <div key={c.contractId} className="p-4">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <Link
                          to={`/contracts/${c.contractId}`}
                          className="font-medium text-slate-900 hover:text-blue-600 truncate"
                        >
                          {c.clientName} — {c.contractName}
                        </Link>
                        <span className="font-mono-tabular text-xs font-semibold text-slate-700 shrink-0">
                          {c.usagePercent}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full rounded-sm bg-slate-100 overflow-hidden">
                        <div className={`h-full ${barColor}`} style={{ width: `${barPct}%` }} />
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                        <span>
                          Consumed {formatHoursDecimal(c.consumedMinutes)} /{' '}
                          {formatHoursDecimal(c.includedMinutes)} included
                        </span>
                        <span>
                          Remaining: {formatHoursDecimal(c.remainingMinutes)}
                          {c.overageMinutes > 0 && (
                            <span className="ml-2 font-semibold text-rose-700">
                              · Overage: {formatHoursDecimal(c.overageMinutes)}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
