import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import { formatDateTime } from '../lib/formatters.ts';
import {
  AlertBanner,
  Modal,
  PaginationControls,
  RoleTag,
} from '../components/ui/Badges.tsx';
import { USER_ROLES, type UserRole, type UserStatus } from '../../shared/enums.ts';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface UserRow {
  id: string;
  clientId: string | null;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  lastLoginAt: string | null;
  createdAt: string;
}

export function TeamPage() {
  const { user } = useAuth();
  const isOwner = user?.role === 'MSP_OWNER';

  const [users, setUsers] = useState<UserRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('TECHNICIAN');
  const [newClientId, setNewClientId] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [confirmToggleUser, setConfirmToggleUser] = useState<UserRow | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        page,
        pageSize: 20,
        role: roleFilter || undefined,
      });
      const res = await apiClient.getPaginated<UserRow>(`/users${qs}`);
      setUsers(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load users');
    } finally {
      setLoading(false);
    }
  }, [page, roleFilter]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!isOwner) return;
    apiClient
      .getPaginated<{ id: string; name: string }>('/clients?page=1&pageSize=100')
      .then((res) => setClients(res.data))
      .catch(() => {});
  }, [isOwner]);

  const isClientRole = newRole === 'CLIENT_ADMIN' || newRole === 'CLIENT_REQUESTER';

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      await apiClient.post('/users', {
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        ...(isClientRole ? { clientId: newClientId } : { clientId: null }),
      });
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      await loadUsers();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to create user');
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleChange(target: UserRow, role: UserRole) {
    setError(null);
    try {
      await apiClient.patch(`/users/${target.id}`, { role });
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update role');
    }
  }

  async function handleConfirmToggleStatus() {
    if (!confirmToggleUser) return;
    setError(null);
    try {
      const nextStatus: UserStatus = confirmToggleUser.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await apiClient.patch(`/users/${confirmToggleUser.id}`, { status: nextStatus });
      setConfirmToggleUser(null);
      await loadUsers();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to update user status');
      setConfirmToggleUser(null);
    }
  }

  const clientNameById = new Map(clients.map((c) => [c.id, c.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Team &amp; Portal Users</h1>
          <p className="text-sm text-slate-500">
            {isOwner
              ? 'Manage MSP staff and client portal access within your tenant.'
              : 'Directory of MSP staff members.'}
          </p>
        </div>
        {isOwner && (
          <button
            type="button"
            onClick={() => {
              setFormError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Add User
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 flex items-center gap-3">
        <select
          value={roleFilter}
          onChange={(e) => {
            setPage(1);
            setRoleFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
        >
          <option value="">All Visible Roles</option>
          {(isOwner ? USER_ROLES : (['MSP_OWNER', 'MANAGER', 'TECHNICIAN'] as const)).map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading users...
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  {isOwner && <th className="py-3 px-4">Client Scope</th>}
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Login</th>
                  {isOwner && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4 font-medium text-slate-900">{u.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{u.email}</td>
                    <td className="py-3 px-4">
                      {isOwner && u.id !== user?.id && !u.clientId ? (
                        <select
                          value={u.role}
                          onChange={(e) => void handleRoleChange(u, e.target.value as UserRole)}
                          className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                        >
                          <option value="MSP_OWNER">MSP_OWNER</option>
                          <option value="MANAGER">MANAGER</option>
                          <option value="TECHNICIAN">TECHNICIAN</option>
                        </select>
                      ) : (
                        <RoleTag role={u.role} />
                      )}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-slate-600">
                        {u.clientId ? clientNameById.get(u.clientId) ?? u.clientId : 'MSP Staff'}
                      </td>
                    )}
                    <td className="py-3 px-4">
                      <span
                        className={
                          u.status === 'ACTIVE'
                            ? 'text-emerald-700 font-medium text-xs'
                            : 'text-slate-400 font-medium text-xs'
                        }
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                      {formatDateTime(u.lastLoginAt)}
                    </td>
                    {isOwner && (
                      <td className="py-3 px-4 text-right">
                        {u.id !== user?.id && (
                          <button
                            type="button"
                            onClick={() => setConfirmToggleUser(u)}
                            className="text-xs font-medium text-slate-600 hover:text-rose-700"
                          >
                            {u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationControls meta={meta} onPageChange={setPage} />
        </div>
      )}

      <Modal open={createOpen} title="Add User Account" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreateUser} className="space-y-4">
          {formError && <AlertBanner variant="error">{formError}</AlertBanner>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              minLength={2}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Email *</label>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Initial Password * <span className="text-xs text-slate-400">(min 10 characters)</span>
            </label>
            <input
              type="password"
              required
              minLength={10}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Role *</label>
            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          {isClientRole && (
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
          )}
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
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium"
            >
              {saving ? 'Creating...' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(confirmToggleUser)}
        title={confirmToggleUser?.status === 'ACTIVE' ? 'Deactivate User' : 'Reactivate User'}
        onClose={() => setConfirmToggleUser(null)}
      >
        {confirmToggleUser && (
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              {confirmToggleUser.status === 'ACTIVE'
                ? `Deactivating ${confirmToggleUser.name} (${confirmToggleUser.email}) immediately invalidates all active sessions.`
                : `Reactivate ${confirmToggleUser.name} (${confirmToggleUser.email})?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmToggleUser(null)}
                className="px-3.5 py-2 rounded-md border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmToggleStatus()}
                className="px-4 py-2 rounded-md bg-rose-600 text-white text-sm font-medium hover:bg-rose-700"
              >
                Confirm
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
