import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, History, MessageSquare } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError } from '../lib/api-client.ts';
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
  PRIORITY_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  todayIsoDate,
} from '../lib/formatters.ts';
import {
  AlertBanner,
  Modal,
  PriorityTag,
  SlaStateTag,
  TicketStatusTag,
} from '../components/ui/Badges.tsx';
import {
  TICKET_PRIORITIES,
  type CommentVisibility,
  type SlaState,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
  type UserRole,
} from '../../shared/enums.ts';

interface TicketDetail {
  id: string;
  clientId: string;
  clientName: string;
  contractId: string | null;
  reference: string;
  subject: string;
  description: string;
  category: TicketCategory;
  priority: TicketPriority;
  status: TicketStatus;
  resolutionSummary: string | null;
  assignee: { id: string; name: string; email: string } | null;
  requester: { type: 'USER' | 'CONTACT'; id: string; name: string; email: string | null } | null;
  sla: {
    slaState: SlaState;
    responseState: SlaState;
    resolutionState: SlaState;
    responseRemainingMinutes: number | null;
    resolutionRemainingMinutes: number | null;
    responseMinutesTarget: number;
    resolutionMinutesTarget: number;
    responseDueAt: string | null;
    resolutionDueAt: string | null;
    firstRespondedAt: string | null;
    resolvedAt: string | null;
    closedAt: string | null;
  };
  totalLoggedMinutes?: number;
  createdAt: string;
  updatedAt: string;
}

interface CommentItem {
  id: string;
  body: string;
  visibility: CommentVisibility;
  author: { id: string; name: string; role: UserRole };
  createdAt: string;
}

interface HistoryItem {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  actor: { id: string; name: string; role: UserRole };
  createdAt: string;
}

interface TimeEntryItem {
  id: string;
  workDate: string;
  durationMinutes: number;
  description: string;
  billable: boolean;
  contractEligible: boolean;
  technicianName: string;
  contractId: string | null;
}

const VALID_NEXT_STATUSES: Record<TicketStatus, TicketStatus[]> = {
  NEW: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  OPEN: ['IN_PROGRESS', 'PENDING_CLIENT', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['OPEN', 'PENDING_CLIENT', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  PENDING_CLIENT: ['OPEN', 'IN_PROGRESS', 'PENDING_THIRD_PARTY', 'RESOLVED', 'CLOSED'],
  PENDING_THIRD_PARTY: ['OPEN', 'IN_PROGRESS', 'PENDING_CLIENT', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['OPEN', 'IN_PROGRESS', 'CLOSED'],
  CLOSED: ['OPEN'],
};

export function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();

  const isStaff = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER' || user?.role === 'TECHNICIAN';
  const isOwnerOrManager = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER';

  const [ticket, setTicket] = useState<TicketDetail | null>(null);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntryItem[]>([]);
  const [staffList, setStaffList] = useState<Array<{ id: string; name: string; role: string }>>([]);

  const [activeTab, setActiveTab] = useState<'comments' | 'time' | 'history'>('comments');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [commentBody, setCommentBody] = useState('');
  const [commentVisibility, setCommentVisibility] = useState<CommentVisibility>('PUBLIC');
  const [postingComment, setPostingComment] = useState(false);

  const [resolveOpen, setResolveOpen] = useState(false);
  const [resolutionText, setResolutionText] = useState('');
  const [transitioning, setTransitioning] = useState(false);

  const [workDate, setWorkDate] = useState(todayIsoDate());
  const [hoursInput, setHoursInput] = useState('0');
  const [minsInput, setMinsInput] = useState('30');
  const [timeDescription, setTimeDescription] = useState('');
  const [billable, setBillable] = useState(true);
  const [contractEligible, setContractEligible] = useState(true);
  const [loggingTime, setLoggingTime] = useState(false);

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, commentsRes, historyRes] = await Promise.all([
        apiClient.get<TicketDetail>(`/tickets/${id}`),
        apiClient.getPaginated<CommentItem>(`/tickets/${id}/comments?page=1&pageSize=100`),
        apiClient.getPaginated<HistoryItem>(`/tickets/${id}/history?page=1&pageSize=100`),
      ]);
      setTicket(detail);
      setComments(commentsRes.data);
      setHistory(historyRes.data);

      if (isStaff) {
        const timeRes = await apiClient.getPaginated<TimeEntryItem>(
          `/tickets/${id}/time-entries?page=1&pageSize=100`,
        );
        setTimeEntries(timeRes.data);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load ticket');
    } finally {
      setLoading(false);
    }
  }, [id, isStaff]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!isOwnerOrManager) return;
    apiClient
      .getPaginated<{ id: string; name: string; role: string }>('/users?page=1&pageSize=100&status=ACTIVE')
      .then((res) =>
        setStaffList(res.data.filter((u) => ['MSP_OWNER', 'MANAGER', 'TECHNICIAN'].includes(u.role))),
      )
      .catch(() => {});
  }, [isOwnerOrManager]);

  async function handleAssignChange(assigneeId: string) {
    if (!ticket) return;
    setActionError(null);
    try {
      await apiClient.post(`/tickets/${ticket.id}/assign`, {
        assigneeId: assigneeId || null,
      });
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Assignment failed');
    }
  }

  async function handlePriorityChange(priority: TicketPriority) {
    if (!ticket) return;
    setActionError(null);
    try {
      await apiClient.patch(`/tickets/${ticket.id}`, { priority });
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update priority');
    }
  }

  async function executeTransition(nextStatus: TicketStatus, resolutionSummary?: string) {
    if (!ticket) return;
    setActionError(null);
    setTransitioning(true);
    try {
      await apiClient.post(`/tickets/${ticket.id}/status`, {
        status: nextStatus,
        ...(resolutionSummary !== undefined ? { resolutionSummary } : {}),
      });
      setResolveOpen(false);
      setResolutionText('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Status update failed');
    } finally {
      setTransitioning(false);
    }
  }

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (!ticket || !commentBody.trim()) return;
    setActionError(null);
    setPostingComment(true);
    try {
      await apiClient.post(`/tickets/${ticket.id}/comments`, {
        body: commentBody.trim(),
        visibility: isStaff ? commentVisibility : 'PUBLIC',
      });
      setCommentBody('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  }

  async function handleLogTime(e: FormEvent) {
    e.preventDefault();
    if (!ticket) return;
    const totalMinutes = (Number(hoursInput) || 0) * 60 + (Number(minsInput) || 0);
    if (totalMinutes < 1 || totalMinutes > 1440) {
      setActionError('Time entry duration must be between 1 and 1,440 minutes (24 hours).');
      return;
    }
    setActionError(null);
    setLoggingTime(true);
    try {
      await apiClient.post(`/tickets/${ticket.id}/time-entries`, {
        workDate,
        durationMinutes: totalMinutes,
        description: timeDescription.trim(),
        billable,
        contractEligible,
      });
      setTimeDescription('');
      await loadAll();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to log time');
    } finally {
      setLoggingTime(false);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading ticket...</div>;
  }

  if (error || !ticket) {
    return (
      <div className="space-y-4">
        <Link to="/tickets" className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to tickets
        </Link>
        <AlertBanner variant="error">{error ?? 'Ticket not found'}</AlertBanner>
      </div>
    );
  }

  const canModifyThisTicket =
    isOwnerOrManager || (user?.role === 'TECHNICIAN' && ticket.assignee?.id === user.id);

  const availableTransitions = VALID_NEXT_STATUSES[ticket.status].filter((next) => {
    const isReopen =
      (ticket.status === 'RESOLVED' && (next === 'OPEN' || next === 'IN_PROGRESS')) ||
      (ticket.status === 'CLOSED' && next === 'OPEN');
    if (isReopen && !isOwnerOrManager) return false;
    if (ticket.status === 'NEW' && next === 'CLOSED' && !isOwnerOrManager) return false;
    return true;
  });

  const computedMinutes = (Number(hoursInput) || 0) * 60 + (Number(minsInput) || 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to tickets
        </Link>
        <div className="flex items-center gap-2">
          <PriorityTag priority={ticket.priority} />
          <TicketStatusTag status={ticket.status} />
          <SlaStateTag state={ticket.sla.slaState} />
        </div>
      </div>

      {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="font-mono-tabular text-sm font-semibold text-blue-600">
                {ticket.reference}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-medium text-slate-600">{ticket.category}</span>
            </div>
            <h1 className="mt-1 text-xl font-semibold text-slate-900">{ticket.subject}</h1>
            <div className="mt-3 text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
              {ticket.description}
            </div>

            {ticket.resolutionSummary && (
              <div className="mt-4 p-3.5 rounded-md border border-emerald-200 bg-emerald-50">
                <div className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                  Resolution Summary
                </div>
                <p className="mt-1 text-sm text-emerald-950 whitespace-pre-wrap">
                  {ticket.resolutionSummary}
                </p>
              </div>
            )}
          </div>

          {/* Status Transition Toolbar */}
          {isStaff && canModifyThisTicket && availableTransitions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Transition Status
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {availableTransitions.map((next) => (
                  <button
                    key={next}
                    type="button"
                    disabled={transitioning}
                    onClick={() => {
                      if (next === 'RESOLVED') {
                        setResolutionText(ticket.resolutionSummary ?? '');
                        setResolveOpen(true);
                      } else {
                        void executeTransition(next);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border ${
                      next === 'RESOLVED'
                        ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {STATUS_LABELS[next]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tabs */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="flex border-b border-slate-200 bg-slate-50 px-2">
              <button
                type="button"
                onClick={() => setActiveTab('comments')}
                className={`inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 ${
                  activeTab === 'comments'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-4 h-4" />
                Comments ({comments.length})
              </button>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setActiveTab('time')}
                  className={`inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 ${
                    activeTab === 'time'
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  Time Entries ({timeEntries.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 ${
                  activeTab === 'history'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <History className="w-4 h-4" />
                History ({history.length})
              </button>
            </div>

            {activeTab === 'comments' && (
              <div className="p-5 space-y-5">
                {comments.length === 0 ? (
                  <p className="text-sm text-slate-500">No comments yet.</p>
                ) : (
                  <div className="space-y-3">
                    {comments.map((c) => (
                      <div
                        key={c.id}
                        className={`p-3.5 rounded-lg border ${
                          c.visibility === 'INTERNAL'
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{c.author.name}</span>
                            <span className="text-slate-500">{ROLE_LABELS[c.author.role]}</span>
                            {c.visibility === 'INTERNAL' && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-medium border border-amber-300">
                                Internal Note
                              </span>
                            )}
                          </div>
                          <span className="text-slate-400 tabular-nums">
                            {formatDateTime(c.createdAt)}
                          </span>
                        </div>
                        <p className="mt-2 text-sm text-slate-800 whitespace-pre-wrap">{c.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddComment} className="pt-4 border-t border-slate-200 space-y-3">
                  {isStaff && (
                    <div className="flex items-center gap-4 text-sm">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="visibility"
                          checked={commentVisibility === 'PUBLIC'}
                          onChange={() => setCommentVisibility('PUBLIC')}
                        />
                        <span className="font-medium text-slate-800">Public reply (client visible)</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          name="visibility"
                          checked={commentVisibility === 'INTERNAL'}
                          onChange={() => setCommentVisibility('INTERNAL')}
                        />
                        <span className="font-medium text-amber-800">Internal staff note</span>
                      </label>
                    </div>
                  )}
                  <textarea
                    required
                    rows={3}
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder={
                      isStaff && commentVisibility === 'INTERNAL'
                        ? 'Add an internal troubleshooting note (hidden from client users)...'
                        : 'Write a reply...'
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={postingComment}
                      className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
                    >
                      {postingComment ? 'Posting...' : 'Post Comment'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {activeTab === 'time' && isStaff && (
              <div className="p-5 space-y-5">
                {ticket.status !== 'CLOSED' ? (
                  <form
                    onSubmit={handleLogTime}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">Log Time Entry</h3>
                      <span className="text-xs font-mono-tabular text-slate-600">
                        Total: {computedMinutes} min ({formatMinutes(computedMinutes)})
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Work Date
                        </label>
                        <input
                          type="date"
                          required
                          value={workDate}
                          onChange={(e) => setWorkDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Hours</label>
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={hoursInput}
                          onChange={(e) => setHoursInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Minutes
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          value={minsInput}
                          onChange={(e) => setMinsInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Work Description *
                      </label>
                      <input
                        type="text"
                        required
                        value={timeDescription}
                        onChange={(e) => setTimeDescription(e.target.value)}
                        placeholder="Describe work performed..."
                        className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-4 text-xs text-slate-700">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={billable}
                            onChange={(e) => setBillable(e.target.checked)}
                          />
                          <span>Billable</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={contractEligible}
                            onChange={(e) => setContractEligible(e.target.checked)}
                          />
                          <span>Counts toward active monthly contract</span>
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={loggingTime}
                        className="px-3.5 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 disabled:opacity-50"
                      >
                        {loggingTime ? 'Saving...' : 'Save Time Entry'}
                      </button>
                    </div>
                  </form>
                ) : (
                  <AlertBanner variant="info">
                    Closed tickets cannot accept new time entries unless reopened by an Owner or Manager.
                  </AlertBanner>
                )}

                {timeEntries.length === 0 ? (
                  <p className="text-sm text-slate-500">No time logged on this ticket yet.</p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                    {timeEntries.map((entry) => (
                      <div key={entry.id} className="p-3.5 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-medium text-slate-900">{entry.description}</div>
                          <div className="mt-1 text-xs text-slate-500">
                            {entry.technicianName} · {formatDateOnly(entry.workDate)} ·{' '}
                            {entry.billable ? 'Billable' : 'Non-billable'} ·{' '}
                            {entry.contractEligible ? 'Contract eligible' : 'Excluded from contract'}
                          </div>
                        </div>
                        <div className="font-mono-tabular text-sm font-semibold text-slate-900">
                          {formatMinutes(entry.durationMinutes)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'history' && (
              <div className="p-5">
                {history.length === 0 ? (
                  <p className="text-sm text-slate-500">No history events recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {history.map((h) => (
                      <div key={h.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="font-medium text-slate-900">{h.actor.name}</span>{' '}
                          <span className="text-slate-600">changed</span>{' '}
                          <span className="font-mono text-xs text-slate-800">{h.field}</span>{' '}
                          {h.oldValue && (
                            <>
                              <span className="text-slate-500">from</span>{' '}
                              <span className="font-medium text-slate-700">{h.oldValue}</span>{' '}
                            </>
                          )}
                          <span className="text-slate-500">to</span>{' '}
                          <span className="font-medium text-slate-900">{h.newValue ?? 'Unassigned'}</span>
                        </div>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Details Sidebar */}
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-sm">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Ticket Details
            </h2>

            <div>
              <div className="text-xs text-slate-500">Client Organization</div>
              <div className="mt-0.5 font-medium text-slate-900">
                {isStaff ? (
                  <Link to={`/clients/${ticket.clientId}`} className="text-blue-600 hover:underline">
                    {ticket.clientName}
                  </Link>
                ) : (
                  ticket.clientName
                )}
              </div>
            </div>

            <div>
              <div className="text-xs text-slate-500">Requester</div>
              <div className="mt-0.5 font-medium text-slate-900">
                {ticket.requester ? ticket.requester.name : '—'}
              </div>
              {ticket.requester?.email && (
                <div className="text-xs text-slate-500">{ticket.requester.email}</div>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-500 mb-1">Assignee</div>
              {isOwnerOrManager ? (
                <select
                  value={ticket.assignee?.id ?? ''}
                  onChange={(e) => void handleAssignChange(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">Unassigned</option>
                  {staffList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="font-medium text-slate-900">
                  {ticket.assignee?.name ?? 'Unassigned'}
                </div>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-500 mb-1">Priority</div>
              {isStaff && canModifyThisTicket && ticket.status !== 'CLOSED' ? (
                <select
                  value={ticket.priority}
                  onChange={(e) => void handlePriorityChange(e.target.value as TicketPriority)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
              ) : (
                <PriorityTag priority={ticket.priority} />
              )}
            </div>

            {isStaff && (
              <div>
                <div className="text-xs text-slate-500">Total Logged Time</div>
                <div className="mt-0.5 font-mono-tabular font-semibold text-slate-900">
                  {formatMinutes(ticket.totalLoggedMinutes ?? 0)}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Created</span>
                <span className="tabular-nums text-slate-800">{formatDateTime(ticket.createdAt)}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Response SLA</span>
                <SlaStateTag state={ticket.sla.responseState} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Response Due</span>
                <span className="tabular-nums text-slate-800">
                  {formatDateTime(ticket.sla.responseDueAt)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">First Response</span>
                <span className="tabular-nums text-slate-800">
                  {formatDateTime(ticket.sla.firstRespondedAt)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Resolution SLA</span>
                <SlaStateTag state={ticket.sla.resolutionState} />
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">Resolution Due</span>
                <span className="tabular-nums text-slate-800">
                  {formatDateTime(ticket.sla.resolutionDueAt)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={resolveOpen}
        title="Resolve Ticket"
        onClose={() => setResolveOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeTransition('RESOLVED', resolutionText);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Resolution Summary *
            </label>
            <textarea
              required
              rows={4}
              value={resolutionText}
              onChange={(e) => setResolutionText(e.target.value)}
              placeholder="Explain root cause and remediation steps..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResolveOpen(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={transitioning}
              className="px-4 py-2 rounded-md bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
            >
              {transitioning ? 'Resolving...' : 'Confirm Resolution'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
