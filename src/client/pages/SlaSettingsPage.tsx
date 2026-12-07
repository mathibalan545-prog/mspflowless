import { useEffect, useState, type FormEvent } from 'react';
import { apiClient, ApiError } from '../lib/api-client.ts';
import { AlertBanner } from '../components/ui/Badges.tsx';
import type { TicketPriority } from '../../shared/enums.ts';

interface SlaPolicyRow {
  id: string | null;
  priority: TicketPriority;
  responseMinutes: number;
  resolutionMinutes: number;
  atRiskPercent: number;
}

export function SlaSettingsPage() {
  const [policies, setPolicies] = useState<SlaPolicyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .get<SlaPolicyRow[]>('/sla-policies')
      .then((res) => setPolicies(res))
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Unable to load SLA policies'))
      .finally(() => setLoading(false));
  }, []);

  function updateField(
    priority: TicketPriority,
    field: 'responseMinutes' | 'resolutionMinutes' | 'atRiskPercent',
    value: number,
  ) {
    setPolicies((prev) =>
      prev.map((p) => (p.priority === priority ? { ...p, [field]: value } : p)),
    );
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await apiClient.put<SlaPolicyRow[]>('/sla-policies', {
        policies: policies.map((p) => ({
          priority: p.priority,
          responseMinutes: Number(p.responseMinutes),
          resolutionMinutes: Number(p.resolutionMinutes),
          atRiskPercent: Number(p.atRiskPercent),
        })),
      });
      setPolicies(updated);
      setSavedMsg('SLA policy targets updated for future tickets.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to save SLA policies');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading SLA policies...</div>;
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">SLA Policy Targets</h1>
        <p className="text-sm text-slate-500">
          MVP SLA tracking uses elapsed clock time (24/7) from ticket creation without pause states.
        </p>
      </div>

      {error && <AlertBanner variant="error">{error}</AlertBanner>}
      {savedMsg && <AlertBanner variant="success">{savedMsg}</AlertBanner>}

      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <th className="py-3 px-4">Priority</th>
              <th className="py-3 px-4">Response Target (min)</th>
              <th className="py-3 px-4">Resolution Target (min)</th>
              <th className="py-3 px-4">At-Risk Threshold (%)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {policies.map((p) => (
              <tr key={p.priority}>
                <td className="py-3 px-4 font-semibold text-slate-900">{p.priority}</td>
                <td className="py-3 px-4">
                  <input
                    type="number"
                    min={1}
                    max={525600}
                    value={p.responseMinutes}
                    onChange={(e) =>
                      updateField(p.priority, 'responseMinutes', Number(e.target.value))
                    }
                    className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-md tabular-nums"
                  />
                </td>
                <td className="py-3 px-4">
                  <input
                    type="number"
                    min={1}
                    max={525600}
                    value={p.resolutionMinutes}
                    onChange={(e) =>
                      updateField(p.priority, 'resolutionMinutes', Number(e.target.value))
                    }
                    className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-md tabular-nums"
                  />
                </td>
                <td className="py-3 px-4">
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={p.atRiskPercent}
                    onChange={(e) =>
                      updateField(p.priority, 'atRiskPercent', Number(e.target.value))
                    }
                    className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-md tabular-nums"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save SLA Policies'}
          </button>
        </div>
      </form>
    </div>
  );
}
