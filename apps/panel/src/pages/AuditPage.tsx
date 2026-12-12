import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { AuditRowDto } from '../types/api';

const AUDIT_ACTION_OPTIONS = [
  'auth.login.success',
  'auth.login.failed',
  'auth.totp.failed',
  'auth.logout',
  'shop.create.requested',
  'shop.create.succeeded',
  'shop.create.failed',
  'shop.status.changed',
  'shop.plan.changed',
  'shop.password.reset',
  'shop.cnic.viewed',
  'shop.sync.run',
  'plan.created',
  'plan.updated',
  'payment.recorded',
  'payment.voided',
  'product.push.failed',
];

interface AuditResponse {
  items: AuditRowDto[];
  nextCursor: number | null;
}

export function AuditPage() {
  const [action, setAction] = useState('');
  const [actor, setActor] = useState<'' | 'admin' | 'system'>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['audit', action, actor, fromDate, toDate],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '25' });
      if (action) qs.set('action', action);
      if (actor) qs.set('actor', actor);
      if (fromDate) qs.set('from', `${fromDate}T00:00:00Z`);
      if (toDate) qs.set('to', `${toDate}T23:59:59Z`);
      if (pageParam !== undefined) qs.set('cursor', String(pageParam));
      return apiFetch<AuditResponse>(`/api/audit?${qs.toString()}`);
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Immutable Audit Log</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Append-only security, onboarding, CNIC reveal, and billing trail.
        </p>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-[#24242E] bg-[#0E0E12] p-4 sm:grid-cols-4">
        <select
          value={action}
          onChange={(e) => setAction(e.target.value)}
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white"
        >
          <option value="">All Actions</option>
          {AUDIT_ACTION_OPTIONS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>

        <select
          value={actor}
          onChange={(e) => setActor(e.target.value as '' | 'admin' | 'system')}
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white"
        >
          <option value="">All Actors</option>
          <option value="admin">Admin</option>
          <option value="system">System (Cron)</option>
        </select>

        <input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          aria-label="From date"
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-xs text-white"
        />

        <input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          aria-label="To date"
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-xs text-white"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">IP</th>
              <th className="px-4 py-3">Timestamp</th>
              <th className="px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-xs text-zinc-400">
                  Loading audit logs...
                </td>
              </tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-xs text-zinc-400">
                  No audit events match your filters.
                </td>
              </tr>
            )}
            {rows.map((row) => {
              const isExpanded = expandedId === row.id;
              return (
                <Fragment key={row.id}>
                  <tr className="hover:bg-[#15151B]/60">
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">#{row.id}</td>
                    <td className="px-4 py-3 text-xs uppercase text-zinc-300">{row.actor}</td>
                    <td className="px-4 py-3 font-mono text-xs text-white">{row.action}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">{row.ip ?? '—'}</td>
                    <td className="px-4 py-3 text-xs text-zinc-400">
                      {new Date(row.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      {row.details ? (
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : row.id)}
                          className="inline-flex items-center gap-1 rounded border border-[#24242E] px-2 py-0.5 text-[11px] text-zinc-300 hover:bg-zinc-800"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-3 w-3" />
                          ) : (
                            <ChevronRight className="h-3 w-3" />
                          )}
                          <span>JSON</span>
                        </button>
                      ) : (
                        <span className="text-xs text-zinc-500">—</span>
                      )}
                    </td>
                  </tr>
                  {isExpanded && row.details && (
                    <tr className="bg-[#050507]">
                      <td colSpan={6} className="px-6 py-3">
                        <pre className="overflow-x-auto font-mono text-[11px] text-zinc-300">
                          {JSON.stringify(row.details, null, 2)}
                        </pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {hasNextPage && (
        <button
          type="button"
          onClick={() => void fetchNextPage()}
          disabled={isFetchingNextPage}
          className="rounded-lg border border-[#24242E] bg-[#0E0E12] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#15151B]"
        >
          {isFetchingNextPage ? 'Loading more...' : 'Load older events'}
        </button>
      )}
    </div>
  );
}
