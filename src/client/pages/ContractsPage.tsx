import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import { formatDateOnly, formatHoursDecimal, todayIsoDate } from '../lib/formatters.ts';
import {
  AlertBanner,
  ContractStatusTag,
  EmptyState,
  Modal,
  PaginationControls,
} from '../components/ui/Badges.tsx';
import { CONTRACT_STATUSES, type ContractStatus } from '../../shared/enums.ts';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface ContractRow {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  status: ContractStatus;
  includedMinutes: number;
  warningThresholdPercent: number;
  startDate: string;
  endDate: string | null;
  currentPeriodUsage: {
    period: string;
    consumedMinutes: number;
    remainingMinutes: number;
    overageMinutes: number;
    usagePercent: number;
    isWarningTriggered: boolean;
    isOverLimit: boolean;
  };
}

export function ContractsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER';
  const isStaff = canManage || user?.role === 'TECHNICIAN';

  const [contracts, setContracts] = useState<ContractRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [clientId, setClientId] = useState('');
  const [name, setName] = useState('');
  const [status, setStatus] = useState<'ACTIVE' | 'DRAFT'>('ACTIVE');
  const [includedHours, setIncludedHours] = useState('20');
  const [thresholdPct, setThresholdPct] = useState('80');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const loadContracts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        page,
        pageSize: 20,
        status: statusFilter || undefined,
      });
      const res = await apiClient.getPaginated<ContractRow>(`/contracts${qs}`);
      setContracts(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load contracts');
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter]);

  useEffect(() => {
    void loadContracts();
  }, [loadContracts]);

  useEffect(() => {
    if (!canManage) return;
    apiClient
      .getPaginated<{ id: string; name: string }>('/clients?page=1&pageSize=100&status=ACTIVE')
      .then((res) => setClients(res.data))
      .catch(() => {});
  }, [canManage]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const includedMinutes = Math.round(Number(includedHours) * 60);
      await apiClient.post('/contracts', {
        clientId,
        name: name.trim(),
        status,
        periodType: 'MONTHLY',
        includedMinutes,
        warningThresholdPercent: Number(thresholdPct) || 80,
        startDate,
        endDate: endDate || null,
        notes: notes.trim() || null,
      });
      setCreateOpen(false);
      setName('');
      setNotes('');
      await loadContracts();
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Failed to create contract');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Service Contracts</h1>
          <p className="text-sm text-slate-500">
            Monthly included service allowances (maximum one ACTIVE contract per client).
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            New Contract
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 flex items-center gap-3">
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
        >
          <option value="">All Contract Statuses</option>
          {CONTRACT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading contracts...
        </div>
      ) : contracts.length === 0 ? (
        <EmptyState
          title="No service contracts found"
          description="Create a monthly retainer contract or adjust the status filter."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Contract</th>
                  {isStaff && <th className="py-3 px-4">Client</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Included / Mo</th>
                  <th className="py-3 px-4">Consumed ({contracts[0]?.currentPeriodUsage.period})</th>
                  <th className="py-3 px-4">Remaining / Overage</th>
                  <th className="py-3 px-4">Start Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-blue-600">
                      <Link to={`/contracts/${c.id}`} className="hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    {isStaff && <td className="py-3 px-4 text-slate-700">{c.clientName}</td>}
                    <td className="py-3 px-4">
                      <ContractStatusTag status={c.status} />
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-800">
                      {formatHoursDecimal(c.includedMinutes)}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular">
                      <span
                        className={
                          c.currentPeriodUsage.isOverLimit
                            ? 'font-semibold text-rose-700'
                            : c.currentPeriodUsage.isWarningTriggered
                              ? 'font-semibold text-amber-700'
                              : 'text-slate-800'
                        }
                      >
                        {formatHoursDecimal(c.currentPeriodUsage.consumedMinutes)} (
                        {c.currentPeriodUsage.usagePercent}%)
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs">
                      <span className="text-slate-700">
                        {formatHoursDecimal(c.currentPeriodUsage.remainingMinutes)} left
                      </span>
                      {c.currentPeriodUsage.overageMinutes > 0 && (
                        <span className="ml-2 font-semibold text-rose-700">
                          (+{formatHoursDecimal(c.currentPeriodUsage.overageMinutes)} overage)
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {formatDateOnly(c.startDate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} title="Create Monthly Service Contract" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          {createError && <AlertBanner variant="error">{createError}</AlertBanner>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Client *</label>
            <select
              required
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">Select client...</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contract Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Managed IT Retainer — 20h"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'DRAFT')}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="DRAFT">DRAFT</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Included Hours</label>
              <input
                type="number"
                required
                min={1}
                step="0.5"
                value={includedHours}
                onChange={(e) => setIncludedHours(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Alert %</label>
              <input
                type="number"
                required
                min={1}
                max={100}
                value={thresholdPct}
                onChange={(e) => setThresholdPct(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">End Date (optional)</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Internal Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium"
            >
              {creating ? 'Creating...' : 'Create Contract'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
