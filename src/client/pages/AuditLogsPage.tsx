import { useCallback, useEffect, useState } from 'react';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import { formatDateTime } from '../lib/formatters.ts';
import { AlertBanner, EmptyState, PaginationControls } from '../components/ui/Badges.tsx';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; name: string | null; email: string | null } | null;
}

export function AuditLogsPage() {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        page,
        pageSize: 25,
        entityType: entityType || undefined,
      });
      const res = await apiClient.getPaginated<AuditRow>(`/audit-logs${qs}`);
      setItems(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [page, entityType]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Audit Log</h1>
        <p className="text-sm text-slate-500">
          Append-only security and operational event history for your MSP tenant.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <select
          value={entityType}
          onChange={(e) => {
            setPage(1);
            setEntityType(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
        >
          <option value="">All Entity Types</option>
          <option value="AUTH">AUTH</option>
          <option value="USER">USER</option>
          <option value="CLIENT">CLIENT</option>
          <option value="TICKET">TICKET</option>
          <option value="TIME_ENTRY">TIME_ENTRY</option>
          <option value="CONTRACT">CONTRACT</option>
          <option value="ASSET">ASSET</option>
          <option value="SLA_POLICY">SLA_POLICY</option>
          <option value="REPORT">REPORT</option>
        </select>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading audit logs...
        </div>
      ) : items.length === 0 ? (
        <EmptyState title="No audit events" description="No events matched the selected entity filter." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Action</th>
                  <th className="py-2.5 px-4">Entity</th>
                  <th className="py-2.5 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((row) => (
                  <tr key={row.id}>
                    <td className="py-2.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(row.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 whitespace-nowrap">
                      {row.actor?.name ?? 'System'}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-medium text-slate-900">
                      {row.action}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-600">{row.entityType}</td>
                    <td className="py-2.5 px-4 font-mono text-xs text-slate-500 max-w-md truncate">
                      {row.metadata ? JSON.stringify(row.metadata) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
