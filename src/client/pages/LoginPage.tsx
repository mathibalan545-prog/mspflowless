import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import { useAuth } from '../app/AuthContext.tsx';
import { ApiError } from '../lib/api-client.ts';
import { signInWithGooglePopup } from '../lib/firebase.ts';
import { AlertBanner } from '../components/ui/Badges.tsx';

const DEMO_ACCOUNTS = [
  { label: 'MSP Owner (TechCare)', email: 'owner@techcare.example', tenantSlug: 'techcare-solutions' },
  { label: 'Operations Manager', email: 'manager@techcare.example', tenantSlug: 'techcare-solutions' },
  { label: 'Technician (Alex)', email: 'alex.tech@techcare.example', tenantSlug: 'techcare-solutions' },
  { label: 'Client Admin (ABC Tech)', email: 'morgan.admin@abctech.example', tenantSlug: 'techcare-solutions' },
  { label: 'Client Requester (ABC Tech)', email: 'sam.user@abctech.example', tenantSlug: 'techcare-solutions' },
  { label: 'MSP Owner (CloudFix Tenant B)', email: 'owner@cloudfix.example', tenantSlug: 'cloudfix-it' },
];

export function LoginPage() {
  const { login, loginWithFirebase } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('owner@techcare.example');
  const [password, setPassword] = useState('MspFlowDemo!2026');
  const [tenantSlug, setTenantSlug] = useState('techcare-solutions');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password, tenantSlug.trim() || undefined);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const idToken = await signInWithGooglePopup();
      await loginWithFirebase(idToken, tenantSlug.trim() || undefined);
      navigate('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-10 px-4">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-blue-600 text-white font-semibold text-base mb-3">
            MF
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">Sign in to MSPFlow</h1>
          <p className="mt-1 text-sm text-slate-600">
            Multi-tenant IT Service Desk &amp; Contract Operations
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6 shadow-xs">
          {error && (
            <div className="mb-4">
              <AlertBanner variant="error">{error}</AlertBanner>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Workspace Slug <span className="text-slate-400 font-normal">(optional if email is unique)</span>
              </label>
              <input
                type="text"
                value={tenantSlug}
                onChange={(e) => setTenantSlug(e.target.value)}
                placeholder="techcare-solutions"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={handleGoogleLogin}
              className="w-full py-2 px-4 rounded-md border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
            >
              Sign in with Google (Workspace SSO)
            </button>
          </div>
        </div>

        <div className="mt-5 bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
            Demo Accounts (Password: MspFlowDemo!2026)
          </p>
          <div className="grid grid-cols-1 gap-1.5">
            {DEMO_ACCOUNTS.map((acct) => (
              <button
                key={acct.email}
                type="button"
                onClick={() => {
                  setEmail(acct.email);
                  setPassword('MspFlowDemo!2026');
                  setTenantSlug(acct.tenantSlug);
                }}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-md text-left text-xs border border-slate-200 hover:bg-slate-50"
              >
                <span className="font-medium text-slate-800">{acct.label}</span>
                <span className="font-mono text-slate-500">{acct.email}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
