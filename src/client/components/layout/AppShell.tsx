import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  FileText,
  HardDrive,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/AuthContext.tsx';
import { apiClient } from '../../lib/api-client.ts';
import { ROLE_LABELS } from '../../lib/formatters.ts';
import type { UserRole } from '../../../shared/enums.ts';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: readonly UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN', 'CLIENT_REQUESTER'],
  },
  {
    to: '/tickets',
    label: 'Tickets',
    icon: Ticket,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN', 'CLIENT_REQUESTER'],
  },
  {
    to: '/clients',
    label: 'Clients',
    icon: Building2,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN'],
  },
  {
    to: '/contracts',
    label: 'Contracts',
    icon: FileText,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'],
  },
  {
    to: '/assets',
    label: 'Assets',
    icon: HardDrive,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN'],
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: BarChart3,
    roles: ['MSP_OWNER', 'MANAGER'],
  },
  {
    to: '/team',
    label: 'Team & Users',
    icon: Users,
    roles: ['MSP_OWNER', 'MANAGER'],
  },
  {
    to: '/sla-settings',
    label: 'SLA Policies',
    icon: Settings,
    roles: ['MSP_OWNER'],
  },
  {
    to: '/audit-logs',
    label: 'Audit Log',
    icon: ShieldCheck,
    roles: ['MSP_OWNER', 'MANAGER'],
  },
  {
    to: '/notifications',
    label: 'Notifications',
    icon: Bell,
    roles: ['MSP_OWNER', 'MANAGER', 'TECHNICIAN', 'CLIENT_ADMIN', 'CLIENT_REQUESTER'],
  },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, tenant, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    apiClient
      .getPaginated<{ id: string }>('/notifications?page=1&pageSize=1&unreadOnly=true')
      .then((res) => {
        if (active) {
          const meta = res.meta as { unreadCount?: number; total: number };
          setUnreadCount(meta.unreadCount ?? meta.total ?? 0);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, location.pathname]);

  if (!user || !tenant) return null;

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="px-5 h-16 flex items-center justify-between border-b border-slate-200">
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-blue-600 text-white font-semibold flex items-center justify-center text-sm shrink-0">
            MF
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">MSPFlow</div>
            <div className="text-xs text-slate-500 truncate">{tenant.name}</div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.to === '/notifications' && unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-xs font-medium rounded-md bg-blue-600 text-white tabular-nums">
                  {unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <div className="text-sm font-medium text-slate-900 truncate">{user.name}</div>
        <div className="text-xs text-slate-500 truncate">{user.email}</div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-700">{ROLE_LABELS[user.role]}</span>
          <button
            type="button"
            onClick={() => {
              void logout().then(() => navigate('/login'));
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-rose-700"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div className="w-64 h-full">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-slate-200 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm font-medium text-slate-500 truncate">
              {tenant.name} · <span className="font-mono-tabular text-slate-700">{tenant.ticketPrefix}</span>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/notifications"
              className="relative p-2 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-4 h-4 rounded-sm bg-blue-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {unreadCount}
                </span>
              )}
            </Link>
            <Link
              to="/tickets?new=1"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
            >
              <Plus className="w-4 h-4" />
              <span>New Ticket</span>
            </Link>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
