import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageCircle,
  ServerOff,
  Store,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router';
import { apiFetch } from '../lib/api';
import { buildWhatsAppReminderUrl, formatPkr } from '../lib/format';
import type { DashboardDto, ProductHealthDto } from '../types/api';

function ProductHealthPill({ entry }: { entry: ProductHealthDto }) {
  if (!entry.configured || entry.status === 'not_connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24242E] bg-[#15151B] px-3 py-1 text-xs text-zinc-400">
        <ServerOff className="h-3.5 w-3.5" />
        <span className="uppercase">{entry.product}: Not connected</span>
      </span>
    );
  }
  if (entry.status === 'healthy') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/50 bg-emerald-950/60 px-3 py-1 text-xs text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span className="uppercase">
          {entry.product}: Healthy {entry.latencyMs !== null ? `(${entry.latencyMs}ms)` : ''}
        </span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-700/50 bg-red-950/60 px-3 py-1 text-xs text-red-300">
      <AlertTriangle className="h-3.5 w-3.5" />
      <span className="uppercase">{entry.product}: Offline</span>
    </span>
  );
}

export function DashboardPage() {
  const dashQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardDto>('/api/dashboard'),
  });

  if (dashQuery.isLoading) {
    return <p className="text-sm text-zinc-400">Loading command dashboard...</p>;
  }

  const dash = dashQuery.data;
  if (!dash) {
    return <p className="text-sm text-red-400">Unable to load dashboard.</p>;
  }

  const kapCounts = dash.countsByProductAndStatus.kap ?? {};
  const printqCounts = dash.countsByProductAndStatus.printq ?? {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Control Plane Overview</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Live multi-product shop health, subscriptions, and sync alerts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {dash.products.map((p) => (
            <ProductHealthPill key={p.product} entry={p} />
          ))}
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Shops</span>
            <Store className="h-4 w-4 text-zinc-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white">{dash.totalShops}</p>
          <p className="mt-1 text-[11px] text-zinc-400">
            KAP active: {kapCounts.active ?? 0} · PrintQ active: {printqCounts.active ?? 0}
          </p>
        </div>

        <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Collected This Month (PKT)</span>
            <Wallet className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white">
            {formatPkr(dash.collectedThisMonthPaisa)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">Non-voided receipts in Asia/Karachi</p>
        </div>

        <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Expiring ≤ 7 Days</span>
            <Clock className="h-4 w-4 text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white">{dash.expiringSoon.length}</p>
          <p className="mt-1 text-[11px] text-zinc-400">Send WhatsApp reminders early</p>
        </div>

        <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Overdue / Sync Errors</span>
            <AlertTriangle className="h-4 w-4 text-[#CF0E21]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-white">
            {dash.overdue.length} / {dash.syncErrors.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">
            {dash.overdue.length} overdue · {dash.syncErrors.length} sync error(s)
          </p>
        </div>
      </div>

      {/* Action lists */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <h2 className="text-sm font-semibold text-white">Expiring & Overdue Subscriptions</h2>
          <div className="mt-4 space-y-2.5">
            {[...dash.overdue, ...dash.expiringSoon].length === 0 && (
              <p className="text-xs text-zinc-500">All active shops are up to date.</p>
            )}
            {[...dash.overdue, ...dash.expiringSoon].map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-[#24242E] bg-[#050507] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <Link
                    to={`/shops/${item.id}`}
                    className="font-semibold text-white hover:text-[#CF0E21]"
                  >
                    {item.name}
                  </Link>
                  <p className="font-mono text-[11px] text-zinc-400">
                    Paid until: {item.paidUntil ?? '—'} · {item.status}
                  </p>
                </div>

                {item.ownerPhone && (
                  <a
                    href={buildWhatsAppReminderUrl(item.ownerPhone, item.name, item.paidUntil)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded border border-[#24242E] px-2.5 py-1 text-[11px] text-emerald-300 hover:bg-emerald-950/60"
                  >
                    <MessageCircle className="h-3 w-3" />
                    <span>Remind</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <h2 className="text-sm font-semibold text-white">Sync Errors</h2>
          <div className="mt-4 space-y-2.5">
            {dash.syncErrors.length === 0 && (
              <p className="text-xs text-zinc-500">Zero product sync errors.</p>
            )}
            {dash.syncErrors.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg border border-red-900/60 bg-red-950/30 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <Link
                    to={`/shops/${item.id}`}
                    className="font-semibold text-white hover:underline"
                  >
                    {item.name}
                  </Link>
                  <p className="text-[11px] text-red-300">{item.lastSyncError ?? 'Sync failed'}</p>
                </div>
                <Link
                  to={`/shops/${item.id}`}
                  className="rounded border border-red-800 px-2.5 py-1 text-[11px] text-red-200 hover:bg-red-900/50"
                >
                  Inspect
                </Link>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
