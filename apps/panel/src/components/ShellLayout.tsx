import { useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  CreditCard,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Printer,
  Store,
} from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { apiFetch } from '../lib/api';
import { BrandMark } from './BrandMark';

interface ShellLayoutProps {
  adminEmail: string;
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/shops', label: 'Shops', icon: Store },
  { to: '/billing', label: 'Billing', icon: CreditCard },
  { to: '/plans', label: 'Plans', icon: Layers },
  { to: '/printq-agents', label: 'PrintQ Agents', icon: Printer },
  { to: '/audit', label: 'Audit', icon: FileText },
];

export function ShellLayout({ adminEmail }: ShellLayoutProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      queryClient.clear();
      navigate('/login', { replace: true });
    }
  }

  return (
    <div className="flex min-h-screen bg-[#050507] text-zinc-100">
      <aside className="flex w-64 shrink-0 flex-col border-r border-[#24242E] bg-[#0E0E12]">
        <div className="flex items-center gap-3 border-b border-[#24242E] px-5 py-4">
          <BrandMark className="h-9 w-9 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">RenderForge</p>
            <p className="truncate text-[11px] uppercase tracking-wider text-[#CF0E21]">
              Super Admin
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#CF0E21]/15 text-white ring-1 ring-[#CF0E21]/40'
                    : 'text-zinc-400 hover:bg-[#15151B] hover:text-zinc-100'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[#24242E] p-4">
          <div className="mb-3 flex items-center gap-2 text-xs text-zinc-400">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span className="truncate" title={adminEmail}>
              {adminEmail}
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#24242E] bg-[#15151B] px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-auto p-8">
        <Outlet />
      </main>
    </div>
  );
}
