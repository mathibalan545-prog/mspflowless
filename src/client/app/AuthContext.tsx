import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { UserRole } from '../../shared/enums.ts';
import { apiClient, setCsrfToken, setOnUnauthorizedHandler } from '../lib/api-client.ts';
import { signOutFirebase } from '../lib/firebase.ts';

export interface AuthUser {
  id: string;
  tenantId: string;
  clientId: string | null;
  name: string;
  email: string;
  role: UserRole;
}

export interface AuthTenant {
  id: string;
  name: string;
  slug: string;
  ticketPrefix: string;
  timezone: string;
}

interface AuthSessionPayload {
  user: AuthUser;
  tenant: AuthTenant;
  csrfToken: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  tenant: AuthTenant | null;
  loading: boolean;
  login: (email: string, password: string, tenantSlug?: string) => Promise<void>;
  loginWithFirebase: (idToken: string, tenantSlug?: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [tenant, setTenant] = useState<AuthTenant | null>(null);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((payload: AuthSessionPayload | null) => {
    if (payload) {
      setUser(payload.user);
      setTenant(payload.tenant);
      setCsrfToken(payload.csrfToken);
    } else {
      setUser(null);
      setTenant(null);
      setCsrfToken('');
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const payload = await apiClient.get<AuthSessionPayload>('/auth/me', true);
      applySession(payload);
    } catch {
      applySession(null);
    } finally {
      setLoading(false);
    }
  }, [applySession]);

  useEffect(() => {
    setOnUnauthorizedHandler(() => {
      applySession(null);
    });
    void refreshSession();
    return () => setOnUnauthorizedHandler(null);
  }, [applySession, refreshSession]);

  const login = useCallback(
    async (email: string, password: string, tenantSlug?: string) => {
      const payload = await apiClient.post<AuthSessionPayload>(
        '/auth/login',
        { email, password, ...(tenantSlug ? { tenantSlug } : {}) },
        true,
      );
      applySession(payload);
    },
    [applySession],
  );

  const loginWithFirebase = useCallback(
    async (idToken: string, tenantSlug?: string) => {
      const payload = await apiClient.post<AuthSessionPayload>(
        '/auth/firebase',
        { idToken, ...(tenantSlug ? { tenantSlug } : {}) },
        true,
      );
      applySession(payload);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    try {
      await apiClient.post('/auth/logout', undefined, true);
    } finally {
      await signOutFirebase();
      applySession(null);
    }
  }, [applySession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        tenant,
        loading,
        login,
        loginWithFirebase,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
