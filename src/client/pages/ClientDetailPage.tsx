import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError } from '../lib/api-client.ts';
import { formatHoursDecimal } from '../lib/formatters.ts';
import { AlertBanner, Modal } from '../components/ui/Badges.tsx';
import type { ClientStatus } from '../../shared/enums.ts';

interface ClientDetail {
  id: string;
  name: string;
  contactEmail: string | null;
  contactPhone: string | null;
  address: string | null;
  internalNote?: string | null;
  status: ClientStatus;
  summary: {
    totalTickets: number;
    openTickets: number;
    activeAssets: number;
    activeContract: {
      id: string;
      name: string;
      includedMinutes: number;
      warningThresholdPercent: number;
      startDate: string;
      endDate: string | null;
    } | null;
  };
}

interface ContactItem {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  isPrimary: boolean;
  isActive: boolean;
}

export function ClientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const canManage = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER';

  const [client, setClient] = useState<ClientDetail | null>(null);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNote, setEditNote] = useState('');
  const [editStatus, setEditStatus] = useState<ClientStatus>('ACTIVE');

  const [contactOpen, setContactOpen] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactTitle, setContactTitle] = useState('');
  const [contactPrimary, setContactPrimary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [detail, contactsRes] = await Promise.all([
        apiClient.get<ClientDetail>(`/clients/${id}`),
        apiClient.getPaginated<ContactItem>(`/clients/${id}/contacts?page=1&pageSize=100`),
      ]);
      setClient(detail);
      setContacts(contactsRes.data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load client');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openEdit() {
    if (!client) return;
    setEditName(client.name);
    setEditEmail(client.contactEmail ?? '');
    setEditPhone(client.contactPhone ?? '');
    setEditAddress(client.address ?? '');
    setEditNote(client.internalNote ?? '');
    setEditStatus(client.status);
    setActionError(null);
    setEditOpen(true);
  }

  async function handleSaveClient(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setSaving(true);
    setActionError(null);
    try {
      await apiClient.patch(`/clients/${client.id}`, {
        name: editName.trim(),
        contactEmail: editEmail.trim() || null,
        contactPhone: editPhone.trim() || null,
        address: editAddress.trim() || null,
        internalNote: editNote.trim() || null,
        status: editStatus,
      });
      setEditOpen(false);
      await loadData();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleAddContact(e: FormEvent) {
    e.preventDefault();
    if (!client) return;
    setSaving(true);
    setActionError(null);
    try {
      await apiClient.post(`/clients/${client.id}/contacts`, {
        name: contactName.trim(),
        email: contactEmail.trim() || null,
        phone: contactPhone.trim() || null,
        jobTitle: contactTitle.trim() || null,
        isPrimary: contactPrimary,
      });
      setContactOpen(false);
      setContactName('');
      setContactEmail('');
      setContactPhone('');
      setContactTitle('');
      setContactPrimary(false);
      await loadData();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to add contact');
    } finally {
      setSaving(false);
    }
  }

  async function toggleContactActive(contact: ContactItem) {
    if (!client) return;
    try {
      await apiClient.patch(`/clients/${client.id}/contacts/${contact.id}`, {
        isActive: !contact.isActive,
      });
      await loadData();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Unable to update contact');
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading client...</div>;
  }

  if (error || !client) {
    return (
      <div className="space-y-4">
        <Link to="/clients" className="inline-flex items-center gap-1.5 text-sm text-blue-600 hover:underline">
          <ArrowLeft className="w-4 h-4" />
          Back to clients
        </Link>
        <AlertBanner variant="error">{error ?? 'Client not found'}</AlertBanner>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to clients
        </Link>
        {canManage && (
          <button
            type="button"
            onClick={openEdit}
            className="px-3.5 py-2 rounded-md border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Edit Organization
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">{client.name}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {client.contactEmail ?? 'No email'} · {client.contactPhone ?? 'No phone'}
            </p>
            {client.address && <p className="mt-1 text-xs text-slate-500">{client.address}</p>}
          </div>
          <span
            className={`px-2.5 py-1 text-xs font-medium rounded-md border ${
              client.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}
          >
            {client.status}
          </span>
        </div>

        {client.internalNote && (
          <div className="mt-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-sm text-amber-950">
            <span className="text-xs font-semibold uppercase tracking-wide block mb-0.5">
              Internal MSP Note
            </span>
            {client.internalNote}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Open / Total Tickets</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {client.summary.openTickets} / {client.summary.totalTickets}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Active Assets</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 tabular-nums">
            {client.summary.activeAssets}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-slate-500">Active Contract</div>
          {client.summary.activeContract ? (
            <Link
              to={`/contracts/${client.summary.activeContract.id}`}
              className="mt-1 block text-sm font-semibold text-blue-600 hover:underline"
            >
              {client.summary.activeContract.name} (
              {formatHoursDecimal(client.summary.activeContract.includedMinutes)}/mo)
            </Link>
          ) : (
            <div className="mt-1 text-sm text-slate-500">No active contract</div>
          )}
        </div>
      </div>

      {/* Contacts */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Client Contacts</h2>
          {canManage && (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setContactOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-blue-600 text-white text-xs font-medium hover:bg-blue-700"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Contact
            </button>
          )}
        </div>
        {contacts.length === 0 ? (
          <div className="p-6 text-sm text-slate-500 text-center">No contacts recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Email</th>
                  <th className="py-2.5 px-4">Phone</th>
                  <th className="py-2.5 px-4">Status</th>
                  {canManage && <th className="py-2.5 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {contacts.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {c.name}
                      {c.isPrimary && (
                        <span className="ml-2 px-1.5 py-0.5 text-[11px] rounded bg-blue-50 text-blue-700 border border-blue-200">
                          Primary
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{c.jobTitle ?? '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{c.email ?? '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600 font-mono-tabular">{c.phone ?? '—'}</td>
                    <td className="py-2.5 px-4">
                      <span className={c.isActive ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                        {c.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {canManage && (
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void toggleContactActive(c)}
                          className="text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                          {c.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={editOpen} title="Edit Client Organization" onClose={() => setEditOpen(false)}>
        <form onSubmit={handleSaveClient} className="space-y-4">
          {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Name *</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Address</label>
            <input
              type="text"
              value={editAddress}
              onChange={(e) => setEditAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Internal Note</label>
            <textarea
              rows={2}
              value={editNote}
              onChange={(e) => setEditNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as ClientStatus)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
            </select>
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

      <Modal open={contactOpen} title="Add Client Contact" onClose={() => setContactOpen(false)}>
        <form onSubmit={handleAddContact} className="space-y-4">
          {actionError && <AlertBanner variant="error">{actionError}</AlertBanner>}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Job Title</label>
            <input
              type="text"
              value={contactTitle}
              onChange={(e) => setContactTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={contactPrimary}
              onChange={(e) => setContactPrimary(e.target.checked)}
            />
            <span>Mark as primary contact</span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setContactOpen(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium"
            >
              {saving ? 'Adding...' : 'Add Contact'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
