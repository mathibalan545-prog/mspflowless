import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { apiClient, ApiError, buildQueryString } from '../lib/api-client.ts';
import {
  AlertBanner,
  AssetStatusTag,
  EmptyState,
  Modal,
  PaginationControls,
} from '../components/ui/Badges.tsx';
import { ASSET_STATUSES, type AssetStatus } from '../../shared/enums.ts';
import type { PaginationMeta } from '../../shared/envelope.ts';

interface AssetRow {
  id: string;
  clientId: string;
  clientName: string;
  name: string;
  assetType: string;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  assignedUser: string | null;
  status: AssetStatus;
  notes?: string | null;
}

export function AssetsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'MSP_OWNER' || user?.role === 'MANAGER';
  const isStaff = canManage || user?.role === 'TECHNICIAN';

  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [meta, setMeta] = useState<PaginationMeta | null>(null);
  const [clients, setClients] = useState<Array<{ id: string; name: string }>>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetRow | null>(null);
  const [formClientId, setFormClientId] = useState('');
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState('Workstation');
  const [formManufacturer, setFormManufacturer] = useState('');
  const [formModel, setFormModel] = useState('');
  const [formSerial, setFormSerial] = useState('');
  const [formAssignedUser, setFormAssignedUser] = useState('');
  const [formStatus, setFormStatus] = useState<AssetStatus>('ACTIVE');
  const [formNotes, setFormNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = buildQueryString({
        page,
        pageSize: 20,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        clientId: isStaff ? clientFilter || undefined : undefined,
      });
      const res = await apiClient.getPaginated<AssetRow>(`/assets${qs}`);
      setAssets(res.data);
      setMeta(res.meta);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load assets');
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, clientFilter, isStaff]);

  useEffect(() => {
    void loadAssets();
  }, [loadAssets]);

  useEffect(() => {
    if (!isStaff) return;
    apiClient
      .getPaginated<{ id: string; name: string }>('/clients?page=1&pageSize=100&status=ACTIVE')
      .then((res) => setClients(res.data))
      .catch(() => {});
  }, [isStaff]);

  function openCreate() {
    setEditingAsset(null);
    setFormClientId(clients[0]?.id ?? '');
    setFormName('');
    setFormType('Workstation');
    setFormManufacturer('');
    setFormModel('');
    setFormSerial('');
    setFormAssignedUser('');
    setFormStatus('ACTIVE');
    setFormNotes('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(asset: AssetRow) {
    setEditingAsset(asset);
    setFormClientId(asset.clientId);
    setFormName(asset.name);
    setFormType(asset.assetType);
    setFormManufacturer(asset.manufacturer ?? '');
    setFormModel(asset.model ?? '');
    setFormSerial(asset.serialNumber ?? '');
    setFormAssignedUser(asset.assignedUser ?? '');
    setFormStatus(asset.status);
    setFormNotes(asset.notes ?? '');
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editingAsset) {
        await apiClient.patch(`/assets/${editingAsset.id}`, {
          name: formName.trim(),
          assetType: formType.trim(),
          manufacturer: formManufacturer.trim() || null,
          model: formModel.trim() || null,
          serialNumber: formSerial.trim() || null,
          assignedUser: formAssignedUser.trim() || null,
          status: formStatus,
          notes: formNotes.trim() || null,
        });
      } else {
        await apiClient.post('/assets', {
          clientId: formClientId,
          name: formName.trim(),
          assetType: formType.trim(),
          manufacturer: formManufacturer.trim() || null,
          model: formModel.trim() || null,
          serialNumber: formSerial.trim() || null,
          assignedUser: formAssignedUser.trim() || null,
          status: formStatus,
          notes: formNotes.trim() || null,
        });
      }
      setModalOpen(false);
      await loadAssets();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Unable to save asset');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Asset Inventory</h1>
          <p className="text-sm text-slate-500">
            {canManage
              ? 'Manage managed client hardware, network gear, and servers.'
              : 'Read-only view of managed client hardware and devices.'}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
          >
            <Plus className="w-4 h-4" />
            Add Asset
          </button>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Name, serial, or assigned user..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
        >
          <option value="">All Statuses</option>
          {ASSET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        {isStaff && (
          <select
            value={clientFilter}
            onChange={(e) => {
              setPage(1);
              setClientFilter(e.target.value);
            }}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading assets...
        </div>
      ) : assets.length === 0 ? (
        <EmptyState title="No assets found" description="Add an asset or adjust your search filters." />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-3 px-4">Asset Name</th>
                  {isStaff && <th className="py-3 px-4">Client</th>}
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Model</th>
                  <th className="py-3 px-4">Serial #</th>
                  <th className="py-3 px-4">Assigned User</th>
                  <th className="py-3 px-4">Status</th>
                  {canManage && <th className="py-3 px-4 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {assets.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-medium text-slate-900">{a.name}</td>
                    {isStaff && <td className="py-3 px-4 text-slate-700">{a.clientName}</td>}
                    <td className="py-3 px-4 text-slate-600">{a.assetType}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {[a.manufacturer, a.model].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-slate-600">
                      {a.serialNumber ?? '—'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{a.assignedUser ?? '—'}</td>
                    <td className="py-3 px-4">
                      <AssetStatusTag status={a.status} />
                    </td>
                    {canManage && (
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEdit(a)}
                          className="text-xs font-medium text-blue-600 hover:underline"
                        >
                          Edit
                        </button>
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

      <Modal
        open={modalOpen}
        title={editingAsset ? 'Edit Asset' : 'Register Asset'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <AlertBanner variant="error">{formError}</AlertBanner>}
          {!editingAsset && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Client *</label>
              <select
                required
                value={formClientId}
                onChange={(e) => setFormClientId(e.target.value)}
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Asset Name *</label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Asset Type *</label>
              <input
                type="text"
                required
                value={formType}
                onChange={(e) => setFormType(e.target.value)}
                placeholder="Server, Workstation, Firewall..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Manufacturer</label>
              <input
                type="text"
                value={formManufacturer}
                onChange={(e) => setFormManufacturer(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Model</label>
              <input
                type="text"
                value={formModel}
                onChange={(e) => setFormModel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Serial Number</label>
              <input
                type="text"
                value={formSerial}
                onChange={(e) => setFormSerial(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Assigned User</label>
              <input
                type="text"
                value={formAssignedUser}
                onChange={(e) => setFormAssignedUser(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as AssetStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
              >
                {ASSET_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Internal Staff Notes
            </label>
            <textarea
              rows={2}
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-md border border-slate-300 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium"
            >
              {saving ? 'Saving...' : 'Save Asset'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
