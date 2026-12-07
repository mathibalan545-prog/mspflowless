import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError } from '../lib/api-client.ts';
import {
  currentPeriodMonth,
  formatDateOnly,
  formatHoursDecimal,
  formatMinutes,
} from '../lib/formatters.ts';
import { AlertBanner, ContractStatusTag, Modal } from '../components/ui/Badges.tsx';
import { CONTRACT_STATUSES, type ContractStatus } from '../../shared/enums.ts';

interface UsageDetail {
  contractId: string;
  period: string;
  periodStart: string;
  periodEnd: string;
  includedMinutes: number;
  consumedMinutes: number;
  remainingMinutes: number;
  overageMinutes: number;
  usagePercent: number;
  warningThresholdPercent: number;
  isWarningTriggered: boolean;
  isOverLimit: boolean;
  contributingEntries?: Array<{
    id: string;
    workDate: string;
    durationMinutes: number;
    description?: string;
    billable?: boolean;
    ticketId: string;
    ticketReference: string;
    ticketSubject: string;
    technicianName?: string;
  }>;
}

interface ContractDetail {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  status: ContractStatus;
  includedMinutes: number;
  warningThresholdPercent: number;
  startDate: string;
  endDate: string | null;
  notes?: string | null;
  currentPeriodUsage: UsageDetail;
}

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const canManage = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER';
  const isStaff = canManage || user?.role === 'TECHNICIAN';

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [period, setPeriod] = useState(currentPeriodMonth());
  const [usage, setUsage] = useState<UsageDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editStatus, setEditStatus] = useState<ContractStatus>('ACTIVE');
  const [editName, setEditName] = useState('');
  const [editIncludedHours, setEditIncludedHours] = useState('20');
  const [editThreshold, setEditThreshold] = useState('80');
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadContract = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, periodUsage] = await Promise.all([
        apiClient.get<ContractDetail>(`/contracts/${id}`),
        apiClient.get<UsageDetail>(`/contracts/${id}/usage?period=${period}`),
      ]);
      setContract(detail);
      setUsage(periodUsage);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load contract');
    } finally {
      setLoading(false);
    }
  }, [id, period]);

  useEffect(() => {
    void loadContract();
  }, [loadContract]);

  function openEdit() {
    if (!contract) return;
    setEditName(contract.name);
    setEditStatus(contract.status);
    setEditIncludedHours(String(contract.includedMinutes / 60));
    setEditThreshold(String(contract.warningThresholdPercent));
    setActionError(null);
    setEditOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!contract) return;
    setSaving(true);
    setActionError(null);
    try {
      await apiClient.patch(`/contracts/${contract.id}`, {
        name: editName.trim(),
        status: editStatus,
        includedMinutes: Math.round(Number(editIncludedHours) * 60),
        warningThresholdPercent: Number(editThreshold) || 80,
      });
      setEditOpen(false);
      await loadContract();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update contract');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading contract...</div>;
  }

  if (error || !contract || !usage) {
    return (
      <div className="space-y-4">
        <Link to="/contracts" className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to contracts
        </Link>
        <AlertBanner variant="error">{error ?? 'Contract not found'}</AlertBanner>
      </div>
    );
  }

  const barPct = Math.min(100, usage.usagePercent);
  const barColor = usage.isOverLimit
    ? 'bg-rose-600'
    : usage.isWarningTriggered
      ? 'bg-amber-500'
      : 'bg-blue-600';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/contracts"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to contracts
        </Link>
        <div className="flex items-center gap-3">
          <label className="text-xs font-medium text-slate-600">Billing Month:</label>
          <input
            type="month"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white font-mono-tabular"
          />
          {canManage && (
            <button
              type="button"
              onClick={openEdit}
              className="px-3.5 py-1.5 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Edit Contract
            </button>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">{contract.clientName}</div>
            <h1 className="text-2xl font-semibold text-slate-900">{contract.name}</h1>
            <p className="mt-1 text-xs text-slate-500">
              Start: {formatDateOnly(contract.startDate)} · End:{' '}
              {contract.endDate ? formatDateOnly(contract.endDate) : 'Ongoing'} · Alert threshold:{' '}
              {contract.warningThresholdPercent}%
            </p>
          </div>
          <ContractStatusTag status={contract.status} />
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="font-medium text-slate-700">
              Usage for {usage.periodStart} to {usage.periodEnd}
            </span>
            <span className="font-mono-tabular font-semibold text-slate-900">{usage.usagePercent}%</span>
          </div>
          <div className="h-3 w-full rounded-sm bg-slate-100 overflow-hidden">
            <div className={`h-full ${barColor}`} style={{ width: `${barPct}%` }} />
          </div>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-xs text-slate-500">Included Hours</div>
              <div className="font-mono-tabular text-lg font-semibold text-slate-900">
                {formatHoursDecimal(usage.includedMinutes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Consumed</div>
              <div className="font-mono-tabular text-lg font-semibold text-slate-900">
                {formatHoursDecimal(usage.consumedMinutes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Remaining</div>
              <div className="font-mono-tabular text-lg font-semibold text-slate-900">
                {formatHoursDecimal(usage.remainingMinutes)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Overage</div>
              <div
                className={`font-mono-tabular text-lg font-semibold ${
                  usage.overageMinutes > 0 ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {formatHoursDecimal(usage.overageMinutes)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Contributing Time Entries ({usage.period})
          </h2>
        </div>
        {!usage.contributingEntries || usage.contributingEntries.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">
            No contract-eligible time entries logged for {usage.period}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Date</th>
                  <th className="py-2.5 px-4">Ticket</th>
                  {isStaff && <th className="py-2.5 px-4">Technician</th>}
                  {isStaff && <th className="py-2.5 px-4">Work Description</th>}
                  <th className="py-2.5 px-4 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {usage.contributingEntries.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2.5 px-4 font-mono-tabular text-xs text-slate-600">
                      {formatDateOnly(e.workDate)}
                    </td>
                    <td className="py-2.5 px-4">
                      <Link
                        to={`/tickets/${e.ticketId}`}
                        className="font-mono-tabular font-medium text-blue-600 hover:underline"
                      >
                        {e.ticketReference}
                      </Link>
                      <span className="ml-2 text-slate-700">{e.ticketSubject}</span>
                    </td>
                    {isStaff && <td className="py-2.5 px-4 text-slate-700">{e.technicianName}</td>}
                    {isStaff && <td className="py-2.5 px-4 text-slate-600">{e.description}</td>}
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-medium text-slate-900">
                      {formatMinutes(e.durationMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={editOpen} title="Edit Service Contract" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleSave} className="space-y-4">
          {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Contract Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as ContractStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {CONTRACT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Included Hours</label>
              <input
                type="number"
                min={1}
                step="0.5"
                value={editIncludedHours}
                onChange={(e) => setEditIncludedHours(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Alert %</label>
              <input
                type="number"
                min={1}
                max={100}
                value={editThreshold}
                onChange={(e) => setEditThreshold(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
