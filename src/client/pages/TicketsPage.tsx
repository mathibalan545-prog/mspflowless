import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import { formatDateTime, PRIORITY_LABELS, STATUS_LABELS } from '../lib/formatters.ts';
import {
  AlertBanner,
  EmptyState,
  Modal,
  PaginationControls,
  PriorityTag,
  SlaStateTag,
  TicketStatusTag,
} from '../components/ui/Badges.tsx';
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  type SlaState,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from '../../shared/enums.ts';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface TicketRow {
  id: string;
  reference: string;
  subject: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  clientId: string;
  clientName: string;
  assigneeId: string | null;
  assigneeName: string | null;
  slaState: SlaState;
  responseDueAt: string | null;
  resolutionDueAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ClientOption {
  id: string;
  name: string;
  status: string;
}

interface ContactOption {
  id: string;
  name: string;
  email: string | null;
  isActive: boolean;
}

interface StaffOption {
  id: string;
  name: string;
  role: string;
}

export function TicketsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const isStaff = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER' || user?.role === 'TECHNICIAN';

  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [clients, setClients] = useState<ClientOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);

  const [createOpen, setCreateOpen] = useState(searchParams.get('new') === '1');
  const [newClientId, setNewClientId] = useState('');
  const [contacts, setContacts] = useState<ContactOption[]>([]);
  const [newContactId, setNewContactId] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState<TicketCategory>('OTHER');
  const [newPriority, setNewPriority] = useState<TicketPriority>('MEDIUM');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setCreateOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!isStaff) return;
    apiClient
      .getPaginated<ClientOption>('/clients?page=1&pageSize=100&status=ACTIVE')
      .then((res) => setClients(res.data))
      .catch(() => {});
    apiClient
      .getPaginated<StaffOption>('/users?page=1&pageSize=100&status=ACTIVE')
      .then((res) =>
        setStaff(res.data.filter((u) => ['MSP_OWNER', 'MANAGER', 'TECHNICIAN'].includes(u.role))),
      )
      .catch(() => {});
  }, [isStaff]);

  useEffect(() => {
    if (!isStaff || !newClientId) {
      setContacts([]);
      setNewContactId('');
      return;
    }
    apiClient
      .getPaginated<ContactOption>(`/clients/${newClientId}/contacts?page=1&pageSize=100&isActive=true`)
      .then((res) => setContacts(res.data))
      .catch(() => setContacts([]));
  }, [isStaff, newClientId]);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        page,
        pageSize: 20,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        clientId: isStaff ? clientFilter || undefined : undefined,
        assigneeId: isStaff ? assigneeFilter || undefined : undefined,
      });
      const res = await apiClient.getPaginated<TicketRow>(`/tickets${qs}`);
      setTickets(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, priorityFilter, clientFilter, assigneeFilter, isStaff]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const created = await apiClient.post<{ id: string }>('/tickets', {
        ...(isStaff ? { clientId: newClientId } : {}),
        ...(isStaff && newContactId ? { requesterContactId: newContactId } : {}),
        subject: newSubject.trim(),
        description: newDescription.trim(),
        category: newCategory,
        priority: newPriority,
      });
      setCreateOpen(false);
      setSearchParams({});
      navigate(`/tickets/${created.id}`);
    } catch (err) {
      setCreateError(err instanceof ApiError ? err.message : 'Unable to create ticket');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Tickets</h1>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Manage tenant support queue, SLA deadlines, and technician assignments.'
              : user?.role === 'CLIENT_ADMIN'
                ? 'All support tickets for your organization.'
                : 'Support requests submitted by you.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
        >
          <Plus className="w-4 h-4" />
          New Ticket
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Ref or subject..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">All Statuses</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPage(1);
            setPriorityFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
        >
          <option value="">All Priorities</option>
          {TICKET_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </select>

        {isStaff && (
          <>
            <select
              value={clientFilter}
              onChange={(e) => {
                setPage(1);
                setClientFilter(e.target.value);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={assigneeFilter}
              onChange={(e) => {
                setPage(1);
                setAssigneeFilter(e.target.value);
              }}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              <option value="">All Assignees</option>
              <option value="unassigned">Unassigned</option>
              {staff.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading tickets...
        </div>
      ) : tickets.length === 0 ? (
        <EmptyState
          title="No matching tickets"
          description="Adjust your filters or create a new ticket to get started."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Subject</th>
                  {isStaff && <th className="py-3 px-4">Client</th>}
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">SLA</th>
                  <th className="py-3 px-4">Assignee</th>
                  <th className="py-3 px-4">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono-tabular font-medium text-blue-600 whitespace-nowrap">
                      <Link to={`/tickets/${t.id}`} className="hover:underline">
                        {t.reference}
                      </Link>
                    </td>
                    <td className="py-3 px-4 max-w-sm">
                      <Link
                        to={`/tickets/${t.id}`}
                        className="font-medium text-slate-900 hover:text-blue-600 line-clamp-1"
                      >
                        {t.subject}
                      </Link>
                      <span className="text-xs text-slate-500">{t.category}</span>
                    </td>
                    {isStaff && (
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{t.clientName}</td>
                    )}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <PriorityTag priority={t.priority} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <TicketStatusTag status={t.status} />
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <SlaStateTag state={t.slaState} />
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {t.assigneeName ?? <span className="text-slate-400">Unassigned</span>}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(t.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal
        open={createOpen}
        title="Create Support Ticket"
        onClose={() => {
          setCreateOpen(false);
          setSearchParams({});
        }}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createError && <AlertBanner variant="error">{createError}</AlertBanner>}

          {isStaff && (
            <>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Client Organization *
                </label>
                <select
                  required
                  value={newClientId}
                  onChange={(e) => setNewClientId(e.target.value)}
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

              {newClientId && contacts.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Requester Contact <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <select
                    value={newContactId}
                    onChange={(e) => setNewContactId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="">Log under my staff account</option>
                    {contacts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.email ? `(${c.email})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Subject *</label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={200}
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="Concise summary of the issue"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as TicketCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {TICKET_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {TICKET_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description *</label>
            <textarea
              required
              rows={4}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Steps to reproduce, affected device/user, and urgency context"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setCreateOpen(false);
                setSearchParams({});
              }}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {creating ? 'Creating...' : 'Create Ticket'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
