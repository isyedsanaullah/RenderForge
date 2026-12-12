import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  MessageCircle,
  Plus,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ApiError, apiFetch } from '../lib/api';
import { buildWhatsAppReminderUrl } from '../lib/format';
import type { ProductKey, ShopDto, ShopStatus } from '../types/api';

const STATUS_BADGES: Record<ShopStatus, string> = {
  provisioning: 'bg-amber-950/60 text-amber-300 border-amber-700/50',
  pending: 'bg-zinc-900 text-zinc-300 border-zinc-700',
  trial: 'bg-sky-950/60 text-sky-300 border-sky-700/50',
  active: 'bg-emerald-950/60 text-emerald-300 border-emerald-700/50',
  suspended: 'bg-red-950/60 text-red-300 border-red-700/50',
  archived: 'bg-zinc-900 text-zinc-500 border-zinc-800',
};

export function ShopsPage() {
  const queryClient = useQueryClient();
  const [product, setProduct] = useState<'' | ProductKey>('');
  const [status, setStatus] = useState<'' | ShopStatus>('');
  const [search, setSearch] = useState('');
  const [overdue, setOverdue] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [retryingShop, setRetryingShop] = useState<ShopDto | null>(null);
  const [retryMongoUri, setRetryMongoUri] = useState('');

  const queryParams = new URLSearchParams();
  if (product) queryParams.set('product', product);
  if (status) queryParams.set('status', status);
  if (search.trim()) queryParams.set('search', search.trim());
  if (overdue) queryParams.set('overdue', 'true');
  const qs = queryParams.toString();

  const shopsQuery = useQuery({
    queryKey: ['shops', product, status, search, overdue],
    queryFn: () => apiFetch<{ shops: ShopDto[] }>(`/api/shops${qs ? `?${qs}` : ''}`),
  });

  const syncMutation = useMutation({
    mutationFn: () => apiFetch<{ synced: number }>('/api/shops/sync', { method: 'POST' }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Sync failed');
    },
  });

  const retryMutation = useMutation({
    mutationFn: ({ id, mongoUri }: { id: string; mongoUri?: string }) =>
      apiFetch(`/api/shops/${id}/retry`, {
        method: 'POST',
        body: JSON.stringify(mongoUri ? { mongoUri } : {}),
      }),
    onSuccess: () => {
      setRetryingShop(null);
      setRetryMongoUri('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : 'Retry failed');
    },
  });

  const shopList = shopsQuery.data?.shops ?? [];

  function handleRetryClick(shop: ShopDto) {
    if (shop.status === 'provisioning' && shop.product === 'kap') {
      setRetryingShop(shop);
      setRetryMongoUri('');
      return;
    }
    retryMutation.mutate({ id: shop.id });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Shops</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Manage tenant shops across KAP Inventory and PrintQ.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending}
            className="inline-flex items-center gap-2 rounded-lg border border-[#24242E] bg-[#0E0E12] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#15151B] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{syncMutation.isPending ? 'Syncing...' : 'Sync from Products'}</span>
          </button>

          <Link
            to="/shops/new"
            className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Shop</span>
          </Link>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-[#24242E] bg-[#0E0E12] p-4 sm:grid-cols-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search shop name, slug, or email..."
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
        />

        <select
          value={product}
          onChange={(e) => setProduct(e.target.value as '' | ProductKey)}
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white focus:border-[#CF0E21] focus:outline-none"
        >
          <option value="">All Products</option>
          <option value="kap">KAP</option>
          <option value="printq">PrintQ</option>
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as '' | ShopStatus)}
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white focus:border-[#CF0E21] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="trial">Trial</option>
          <option value="pending">Pending</option>
          <option value="provisioning">Provisioning</option>
          <option value="suspended">Suspended</option>
          <option value="archived">Archived</option>
        </select>

        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={overdue}
            onChange={(e) => setOverdue(e.target.checked)}
            className="accent-[#CF0E21]"
          />
          <span>Overdue only</span>
        </label>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-900 bg-red-950/50 px-4 py-3 text-xs text-red-300">
          {actionError}
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Shop</th>
              <th className="px-4 py-3">Owner / CNIC</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Paid Until</th>
              <th className="px-4 py-3">Status & Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {shopsQuery.isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-400">
                  Loading shops...
                </td>
              </tr>
            )}
            {!shopsQuery.isLoading && shopList.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-400">
                  No shops match your filters.
                </td>
              </tr>
            )}
            {shopList.map((shop) => (
              <tr key={shop.id} className="hover:bg-[#15151B]/50">
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    {shop.logoUrl ? (
                      <img
                        src={shop.logoUrl}
                        alt={shop.name}
                        className="h-9 w-9 rounded-lg border border-[#24242E] bg-[#050507] object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#24242E] bg-[#15151B] text-xs font-bold text-zinc-400">
                        {shop.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/shops/${shop.id}`}
                          className="font-semibold text-white hover:text-[#CF0E21]"
                        >
                          {shop.name}
                        </Link>
                        {shop.isProtected && (
                          <span
                            title="Protected live shop"
                            className="inline-flex items-center gap-1 rounded bg-amber-950/60 px-1.5 py-0.5 text-[10px] font-medium text-amber-300 ring-1 ring-amber-700/40"
                          >
                            <Shield className="h-2.5 w-2.5" />
                            Protected
                          </span>
                        )}
                      </div>
                      <p className="font-mono text-[11px] text-zinc-400">
                        {shop.product.toUpperCase()} · {shop.slug}
                      </p>
                    </div>
                  </div>
                </td>

                <td className="px-4 py-3">
                  <p className="text-xs font-medium text-zinc-200">
                    {shop.ownerName || shop.ownerEmail}
                  </p>
                  <p className="font-mono text-[11px] text-zinc-400">
                    {shop.ownerCnicMasked ?? 'No CNIC stored'}
                  </p>
                </td>

                <td className="px-4 py-3">
                  {shop.ownerPhone ? (
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-zinc-300">{shop.ownerPhone}</span>
                      <a
                        href={buildWhatsAppReminderUrl(
                          shop.ownerPhone,
                          shop.name,
                          shop.paidUntil
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Send WhatsApp reminder"
                        className="rounded p-1 text-emerald-400 hover:bg-emerald-950/60"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-500">—</span>
                  )}
                </td>

                <td className="px-4 py-3 text-xs text-zinc-300">
                  {shop.plan ? shop.plan.name : <span className="text-zinc-500">—</span>}
                </td>

                <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                  {shop.paidUntil ?? <span className="text-zinc-500">—</span>}
                </td>

                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
                        STATUS_BADGES[shop.status]
                      }`}
                    >
                      {shop.status}
                    </span>

                    {shop.syncState === 'error' && (
                      <button
                        type="button"
                        onClick={() => handleRetryClick(shop)}
                        disabled={retryMutation.isPending}
                        title={shop.lastSyncError ?? 'Sync error — click to retry'}
                        className="inline-flex items-center gap-1 rounded-full border border-red-800 bg-red-950/70 px-2.5 py-0.5 text-[11px] font-medium text-red-300 hover:bg-red-900/60"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Retry provisioning URI prompt modal */}
      {retryingShop && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#24242E] bg-[#0E0E12] p-6">
            <h2 className="text-base font-semibold text-white">
              Retry Provisioning — {retryingShop.name}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Because RenderForge never stores shop MongoDB URIs, paste the Atlas URI again to
              complete provisioning.
            </p>
            <input
              type="password"
              value={retryMongoUri}
              onChange={(e) => setRetryMongoUri(e.target.value)}
              placeholder="mongodb+srv://..."
              className="mt-4 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRetryingShop(null)}
                className="rounded-lg border border-[#24242E] px-4 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!retryMongoUri.trim() || retryMutation.isPending}
                onClick={() =>
                  retryMutation.mutate({ id: retryingShop.id, mongoUri: retryMongoUri.trim() })
                }
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {retryMutation.isPending ? 'Retrying...' : 'Retry Provisioning'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
