import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { UserRole } from './shared/enums.ts';
import { AuthProvider, useAuth } from './client/app/AuthContext.tsx';
import { AppShell } from './client/components/layout/AppShell.tsx';
import { AlertBanner } from './client/components/ui/Badges.tsx';
import { AssetsPage } from './client/pages/AssetsPage.tsx';
import { AuditLogsPage } from './client/pages/AuditLogsPage.tsx';
import { ClientDetailPage } from './client/pages/ClientDetailPage.tsx';
import { ClientsPage } from './client/pages/ClientsPage.tsx';
import { ContractDetailPage } from './client/pages/ContractDetailPage.tsx';
import { ContractsPage } from './client/pages/ContractsPage.tsx';
import { DashboardPage } from './client/pages/DashboardPage.tsx';
import { LoginPage } from './client/pages/LoginPage.tsx';
import { NotificationsPage } from './client/pages/NotificationsPage.tsx';
import { ReportsPage } from './client/pages/ReportsPage.tsx';
import { SlaSettingsPage } from './client/pages/SlaSettingsPage.tsx';
import { TeamPage } from './client/pages/TeamPage.tsx';
import { TicketDetailPage } from './client/pages/TicketDetailPage.tsx';
import { TicketsPage } from './client/pages/TicketsPage.tsx';

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles?: readonly UserRole[];
  children: ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <AppShell>
        <AlertBanner variant="error" title="Access Denied">
          Your role ({user.role}) does not have permission to view this section.
        </AlertBanner>
      </AppShell>
    );
  }

  return <AppShell>{children}</AppShell>;
}

function PublicOnlyLogin() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        Loading...
      </div>
    );
  }
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  return <LoginPage />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<PublicOnlyLogin />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tickets"
            element={
              <ProtectedRoute>
                <TicketsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/tickets/:id"
            element={
              <ProtectedRoute>
                <TicketDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clients"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER', 'TECHNICIAN']}>
                <ClientsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clients/:id"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN']}>
                <ClientDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/contracts"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN']}>
                <ContractsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/contracts/:id"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN']}>
                <ContractDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assets"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN']}>
                <AssetsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER']}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/team"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER']}>
                <TeamPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sla-settings"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER']}>
                <SlaSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit-logs"
            element={
              <ProtectedRoute allowedRoles={['MSP_OWNER', 'MANAGER']}>
                <AuditLogsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route
            path="*"
            element={
              <ProtectedRoute>
                <AlertBanner variant="warning" title="Page Not Found">
                  The requested page does not exist.
                </AlertBanner>
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
