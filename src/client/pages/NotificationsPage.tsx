import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import { apiClient, ApiError } from '../lib/api-client.ts';
import { formatDateTime } from '../lib/formatters.ts';
import { AlertBanner, EmptyState, PaginationControls } from '../components/ui/Badges.tsx';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsPage() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = `?page=${page}&pageSize=20${unreadOnly ? '&unreadOnly=true' : ''}`;
      const res = await apiClient.getPaginated<NotificationRow>(`/notifications${qs}`);
      setItems(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load notifications');
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markRead(id: string) {
    try {
      await apiClient.post(`/notifications/${id}/read`);
      await loadNotifications();
    } catch {}
  }

  async function markAllRead() {
    try {
      await apiClient.post('/notifications/read-all');
      await loadNotifications();
    } catch {}
  }

  function entityLink(n: NotificationRow): string | null {
    if (!n.entityId) return null;
    if (n.entityType === 'TICKET') return `/tickets/${n.entityId}`;
    if (n.entityType === 'CONTRACT') return `/contracts/${n.entityId}`;
    return null;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">In-app alerts for ticket assignments, status updates, and contract thresholds.</p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-1.5 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setPage(1);
                setUnreadOnly(e.target.checked);
              }}
            />
            <span>Unread only</span>
          </label>
          <button
            type="button"
            onClick={() => void markAllRead()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <CheckCheck className="w-4 h-4" />
            Mark all read
          </button>
        </div>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading notifications...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications"
          description={unreadOnly ? 'You have no unread notifications.' : 'Alerts will appear here as tickets and contracts change.'}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="divide-y divide-slate-200">
            {items.map((n) => {
              const target = entityLink(n);
              return (
                <div
                  key={n.id}
                  className={`p-4 flex flex-wrap items-start justify-between gap-3 ${
                    n.readAt ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      {!n.readAt && <span className="w-2 h-2 rounded-xs bg-blue-600 shrink-0" />}
                      <span className="text-sm font-semibold text-slate-900">{n.title}</span>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{n.message}</p>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-slate-400">
                      <span className="tabular-nums">{formatDateTime(n.createdAt)}</span>
                      {target && (
                        <Link to={target} className="text-blue-600 font-medium hover:underline">
                          Open record
                        </Link>
                      )}
                    </div>
                  </div>
                  {!n.readAt && (
                    <button
                      type="button"
                      onClick={() => void markRead(n.id)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
