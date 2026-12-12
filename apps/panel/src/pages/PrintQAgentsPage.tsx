import { useQuery } from '@tanstack/react-query';
import { Printer, ServerOff } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { PrintqAgentDto } from '../types/api';

export function PrintQAgentsPage() {
  const query = useQuery({
    queryKey: ['printq-agents'],
    queryFn: () =>
      apiFetch<{ configured: boolean; agents: PrintqAgentDto[] }>('/api/printq/agents'),
  });

  if (query.isLoading) {
    return <p className="text-sm text-zinc-400">Checking PrintQ agents...</p>;
  }

  const data = query.data;
  if (!data?.configured) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold text-white">PrintQ Agents</h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#24242E] bg-[#15151B] px-3 py-1 text-xs text-zinc-400">
            <ServerOff className="h-3.5 w-3.5" />
            <span>Not connected</span>
          </span>
        </div>

        <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-6 text-sm text-zinc-400">
          PrintQ is not connected yet. Hostinger shared hosting leaves PrintQ local-only; once{' '}
          <code className="text-zinc-200">PRODUCT_PRINTQ_URL</code> is configured, live desktop
          printer agents will appear here automatically.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Printer className="h-6 w-6 text-[#CF0E21]" />
        <h1 className="text-2xl font-semibold text-white">PrintQ Agents</h1>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Shop</th>
              <th className="px-4 py-3">Hostname</th>
              <th className="px-4 py-3">Version</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Last Seen</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {data.agents.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-xs text-zinc-400">
                  No desktop print agents registered yet.
                </td>
              </tr>
            )}
            {data.agents.map((agent) => (
              <tr key={agent.id}>
                <td className="px-4 py-3 text-xs text-white">{agent.shopName}</td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-300">{agent.hostname}</td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">
                  {agent.version ?? '—'}
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      agent.status === 'online'
                        ? 'bg-emerald-950/60 text-emerald-300'
                        : 'bg-zinc-900 text-zinc-400'
                    }`}
                  >
                    {agent.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-zinc-400">
                  {agent.lastSeenAt ? new Date(agent.lastSeenAt).toLocaleString() : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
