import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import {
  formatDateOnly,
  formatDateTime,
  formatHoursDecimal,
  formatMinutes,
  monthStartIsoDate,
  todayIsoDate,
} from '../lib/formatters.ts';
import { AlertBanner, PriorityTag, SlaStateTag, TicketStatusTag } from '../components/ui/Badges.tsx';
import type { SlaState, TicketPriority, TicketStatus } from '../../shared/enums.ts';

interface TicketReportData {
  totalTickets: number;
  resolvedCount: number;
  slaMetCount: number;
  slaBreachedOrOverdueCount: number;
  items: Array<{
    id: string;
    reference: string;
    subject: string;
    clientName: string;
    assigneeName: string | null;
    priority: TicketPriority;
    status: TicketStatus;
    slaState: SlaState;
    createdAt: string;
  }>;
}

interface TimeReportData {
  totalMinutes: number;
  billableMinutes: number;
  contractEligibleMinutes: number;
  items: Array<{
    id: string;
    workDate: string;
    clientName: string;
    ticketReference: string;
    ticketSubject: string;
    technicianName: string;
    durationMinutes: number;
    billable: boolean;
    contractEligible: boolean;
    description: string;
  }>;
}

interface ClientSummaryData {
  client: { id: string; name: string; status: string };
  ticketSummary: {
    totalTickets: number;
    resolvedCount: number;
    slaMetCount: number;
    slaBreachedOrOverdueCount: number;
  };
  timeSummary: {
    totalMinutes: number;
    billableMinutes: number;
    contractEligibleMinutes: number;
  };
  contractUsage: {
    includedMinutes: number;
    consumedMinutes: number;
    remainingMinutes: number;
    overageMinutes: number;
    usagePercent: number;
  } | null;
}

export function ReportsPage() {
  const [tab, setTab] = useState<'tickets' | 'time-entries' | 'client-summary'>('tickets');
  const [from, setFrom] = useState(monthStartIsoDate());
  const [to, setTo] = useState(todayIsoDate());
  const [clientId, setClientId] = useState('');
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);

  const [ticketReport, setTicketReport] = useState<TicketReportData | null>(null);
  const [timeReport, setTimeReport] = useState<TimeReportData | null>(null);
  const [clientSummary, setClientSummary] = useState<ClientSummaryData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getPaginated<{ id: string; name: string }>('/clients?page=1&pageSize=100')
      .then((res) => {
        setClients(res.data);
        if (res.data[0]) setClientId((prev) => prev || res.data[0]!.id);
      })
      .catch(() => {});
  }, []);

  const loadReport = useCallback(async () => {
    if (tab === 'client-summary' && !clientId) return;
    setLoading(true);
    setError(null);
    try {
      if (tab === 'tickets') {
        const qs = buildQueryString({ from, to, clientId: clientId || undefined });
        setTicketReport(await apiClient.get<TicketReportData>(`/reports/tickets${qs}`));
      } else if (tab === 'time-entries') {
        const qs = buildQueryString({ from, to, clientId: clientId || undefined });
        setTimeReport(await apiClient.get<TimeReportData>(`/reports/time-entries${qs}`));
      } else {
        const qs = buildQueryString({ from, to, clientId });
        setClientSummary(await apiClient.get<ClientSummaryData>(`/reports/client-summary${qs}`));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to run report');
    } finally {
      setLoading(false);
    }
  }, [tab, from, to, clientId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  async function handleExportCsv() {
    setError(null);
    try {
      const qs = buildQueryString({
        type: tab,
        from,
        to,
        clientId: clientId || undefined,
      });
      await apiClient.downloadCsv(`/reports/export.csv${qs}`, `mspflow-${tab}-${from}-to-${to}.csv`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'CSV export failed');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Operational Reports</h1>
          <p className="text-sm text-slate-500">
            Generate ticket SLA performance, billable hours, and client monthly summaries with CSV export.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          {(
            [
              { id: 'tickets', label: 'Tickets & SLA' },
              { id: 'time-entries', label: 'Time Entries' },
              { id: 'client-summary', label: 'Client Monthly Summary' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium ${
                tab === t.id
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">From</label>
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">To</label>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Client {tab === 'client-summary' ? '*' : '(optional)'}
            </label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {tab !== 'client-summary' && <option value="">All Clients</option>}
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Running report...
        </div>
      ) : tab === 'tickets' && ticketReport ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Total Tickets</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{ticketReport.totalTickets}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Resolved / Closed</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">{ticketReport.resolvedCount}</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">SLA Met</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {ticketReport.slaMetCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">SLA Breached / Overdue</div>
              <div className="mt-1 text-2xl font-semibold text-rose-700 tabular-nums">
                {ticketReport.slaBreachedOrOverdueCount}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Priority</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">SLA</th>
                    <th className="py-2.5 px-4">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {ticketReport.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-4 font-mono-tabular font-medium text-slate-900">
                        {item.reference}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{item.subject}</td>
                      <td className="py-2.5 px-4 text-slate-600">{item.clientName}</td>
                      <td className="py-2.5 px-4">
                        <PriorityTag priority={item.priority} />
                      </td>
                      <td className="py-2.5 px-4">
                        <TicketStatusTag status={item.status} />
                      </td>
                      <td className="py-2.5 px-4">
                        <SlaStateTag state={item.slaState} />
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-500 tabular-nums">
                        {formatDateTime(item.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'time-entries' && timeReport ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Total Logged</div>
              <div className="mt-1 text-2xl font-semibold tabular-nums">
                {formatHoursDecimal(timeReport.totalMinutes)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Billable</div>
              <div className="mt-1 text-2xl font-semibold text-blue-700 tabular-nums">
                {formatHoursDecimal(timeReport.billableMinutes)}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Contract Eligible</div>
              <div className="mt-1 text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatHoursDecimal(timeReport.contractEligibleMinutes)}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4">Client</th>
                    <th className="py-2.5 px-4">Ticket</th>
                    <th className="py-2.5 px-4">Technician</th>
                    <th className="py-2.5 px-4">Description</th>
                    <th className="py-2.5 px-4 text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {timeReport.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                        {formatDateOnly(item.workDate)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{item.clientName}</td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-800">
                        {item.ticketReference}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">{item.technicianName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{item.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-medium">
                        {formatMinutes(item.durationMinutes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : tab === 'client-summary' && clientSummary ? (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">{clientSummary.client.name}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Tickets</div>
              <div className="mt-1 font-semibold text-slate-900 tabular-nums">
                {clientSummary.ticketSummary.totalTickets} total ·{' '}
                {clientSummary.ticketSummary.resolvedCount} resolved
              </div>
              <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                SLA Met: {clientSummary.ticketSummary.slaMetCount} · Breached/Overdue:{' '}
                {clientSummary.ticketSummary.slaBreachedOrOverdueCount}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Logged Hours</div>
              <div className="mt-1 font-semibold text-slate-900 tabular-nums">
                {formatHoursDecimal(clientSummary.timeSummary.totalMinutes)} total
              </div>
              <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                Billable: {formatHoursDecimal(clientSummary.timeSummary.billableMinutes)} ·
                Contract: {formatHoursDecimal(clientSummary.timeSummary.contractEligibleMinutes)}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200">
              <div className="text-xs text-slate-500">Active Contract Usage</div>
              {clientSummary.contractUsage ? (
                <>
                  <div className="mt-1 font-semibold text-slate-900 tabular-nums">
                    {formatHoursDecimal(clientSummary.contractUsage.consumedMinutes)} /{' '}
                    {formatHoursDecimal(clientSummary.contractUsage.includedMinutes)} (
                    {clientSummary.contractUsage.usagePercent}%)
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    Remaining: {formatHoursDecimal(clientSummary.contractUsage.remainingMinutes)} ·
                    Overage: {formatHoursDecimal(clientSummary.contractUsage.overageMinutes)}
                  </div>
                </>
              ) : (
                <div className="mt-1 text-slate-500">No active contract</div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
