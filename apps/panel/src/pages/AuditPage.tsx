import { useInfiniteQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

interface AuditRow {
  id: number;
  actor: string;
  action: string;
  shopId: string | null;
  ip: string | null;
  createdAt: string;
}

interface AuditResponse {
  items: AuditRow[];
  nextCursor: number | null;
}

export function AuditPage() {
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['audit'],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      apiFetch<AuditResponse>(
        pageParam !== undefined ? `/api/audit?limit=25&cursor=${pageParam}` : '/api/audit?limit=25'
      ),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const rows = data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Immutable Audit Log</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Append-only security and billing events recorded in PostgreSQL.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">IP</th>
              <th className="px-4 py-3">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-400">
                  Loading audit logs...
                </td>
              </tr>
            )}
            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-zinc-400">
                  No audit events yet.
                </td>
              </tr>
            )}
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-[#15151B]/60">
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">#{row.id}</td>
                <td className="px-4 py-3 text-xs uppercase text-zinc-300">{row.actor}</td>
                <td className="px-4 py-3 font-mono text-xs text-white">{row.action}</td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">{row.ip ?? '—'}</td>
                <td className="px-4 py-3 text-xs text-zinc-400">
                  {new Date(row.createdAt).toLocaleString()}
                </td>
              </tr>
            ))}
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
