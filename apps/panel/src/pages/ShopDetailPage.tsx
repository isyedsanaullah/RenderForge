import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, apiFetch } from '../lib/api';
import { buildWhatsAppReminderUrl, formatPkr } from '../lib/format';
import type { PaymentDto, PlanDto, ShopDto, ShopLiveStatsDto, ShopStatus } from '../types/api';

export function ShopDetailPage() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [revealedCnic, setRevealedCnic] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<ShopStatus>('active');
  const [statusReason, setStatusReason] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [resetPasswordResult, setResetPasswordResult] = useState<string | null>(null);

  const shopQuery = useQuery({
    queryKey: ['shop', id],
    queryFn: () => apiFetch<{ shop: ShopDto }>(`/api/shops/${id}`),
    enabled: Boolean(id),
  });

  const shop = shopQuery.data?.shop;

  const liveQuery = useQuery({
    queryKey: ['shop-live', id],
    queryFn: () => apiFetch<{ stats: ShopLiveStatsDto }>(`/api/shops/${id}/live`),
    enabled: Boolean(id && shop?.externalId),
    retry: false,
  });

  const plansQuery = useQuery({
    queryKey: ['plans', shop?.product, 'active'],
    queryFn: () =>
      apiFetch<{ plans: PlanDto[] }>(`/api/plans?product=${shop!.product}&activeOnly=true`),
    enabled: Boolean(shop?.product),
  });

  const paymentsQuery = useQuery({
    queryKey: ['payments', id],
    queryFn: () => apiFetch<{ payments: PaymentDto[] }>(`/api/payments?shopId=${id}&includeVoided=true`),
    enabled: Boolean(id),
  });

  // Auto-hide revealed CNIC after 60s
  useEffect(() => {
    if (!revealedCnic) return;
    const t = setTimeout(() => setRevealedCnic(null), 60_000);
    return () => clearTimeout(t);
  }, [revealedCnic]);

  const revealCnicMutation = useMutation({
    mutationFn: () => apiFetch<{ cnic: string }>(`/api/shops/${id}/cnic`),
    onSuccess: (data) => {
      setActionError(null);
      setRevealedCnic(data.cnic);
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Unable to reveal CNIC'),
  });

  const changePlanMutation = useMutation({
    mutationFn: (planId: string) =>
      apiFetch(`/api/shops/${id}/plan`, {
        method: 'PATCH',
        body: JSON.stringify({ planId }),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['shop', id] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Plan change failed'),
  });

  const changeStatusMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/shops/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          statusReason: statusReason.trim(),
          confirmName: shop?.isProtected ? confirmName : undefined,
        }),
      }),
    onSuccess: () => {
      setStatusModalOpen(false);
      setStatusReason('');
      setConfirmName('');
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['shop', id] });
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'Status update failed'),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ temporaryPassword: string }>(`/api/shops/${id}/reset-owner-password`, {
        method: 'POST',
      }),
    onSuccess: (data) => {
      setActionError(null);
      setResetPasswordResult(data.temporaryPassword);
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'Password reset failed'),
  });

  const retryMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/shops/${id}/retry`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['shop', id] });
    },
    onError: (err) => setActionError(err instanceof ApiError ? err.message : 'Retry failed'),
  });

  if (shopQuery.isLoading) {
    return <p className="text-sm text-zinc-400">Loading shop details...</p>;
  }

  if (!shop) {
    return <p className="text-sm text-red-400">Shop not found.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          {shop.logoUrl ? (
            <img
              src={shop.logoUrl}
              alt={shop.name}
              className="h-14 w-14 rounded-xl border border-[#24242E] bg-[#0E0E12] object-cover"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-[#24242E] bg-[#0E0E12] text-base font-bold text-zinc-400">
              {shop.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <Link
              to="/shops"
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>All Shops</span>
            </Link>
            <div className="mt-1 flex items-center gap-2">
              <h1 className="text-2xl font-semibold text-white">{shop.name}</h1>
              {shop.isProtected && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-700/50 bg-amber-950/60 px-2.5 py-0.5 text-xs text-amber-300">
                  <Shield className="h-3 w-3" />
                  Protected Live Shop
                </span>
              )}
            </div>
            <p className="font-mono text-xs text-zinc-400">
              {shop.product.toUpperCase()} · {shop.slug} · Status: {shop.status}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {shop.ownerPhone ? (
            <a
              href={buildWhatsAppReminderUrl(shop.ownerPhone, shop.name, shop.paidUntil)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#24242E] bg-[#0E0E12] px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-[#15151B]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp Reminder</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              title="No normalized phone stored for this legacy synced shop"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-[#24242E] bg-[#0E0E12] px-3.5 py-2 text-xs text-zinc-500"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>No Phone</span>
            </button>
          )}

          <Link
            to={`/billing?shopId=${shop.id}`}
            className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
          >
            Record Payment
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl border border-red-900 bg-red-950/50 px-4 py-3 text-xs text-red-300">
          {actionError}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Owner & KYC */}
        <div className="space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <h2 className="text-sm font-semibold text-white">Owner & KYC</h2>
          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-zinc-400">Owner Name</dt>
              <dd className="text-zinc-100">{shop.ownerName ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Owner Email</dt>
              <dd className="font-mono text-zinc-100">{shop.ownerEmail}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Owner Phone</dt>
              <dd className="font-mono text-zinc-100">{shop.ownerPhone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">CNIC (Encrypted in Panel DB)</dt>
              <dd className="mt-1 flex items-center justify-between gap-2">
                <span className="font-mono text-zinc-100">
                  {revealedCnic ?? shop.ownerCnicMasked ?? 'Not recorded'}
                </span>
                {shop.hasCnic && (
                  <button
                    type="button"
                    onClick={() =>
                      revealedCnic ? setRevealedCnic(null) : revealCnicMutation.mutate()
                    }
                    className="inline-flex items-center gap-1 rounded border border-[#24242E] bg-[#15151B] px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-800"
                  >
                    {revealedCnic ? (
                      <>
                        <EyeOff className="h-3 w-3" />
                        <span>Hide</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3 w-3" />
                        <span>Reveal CNIC</span>
                      </>
                    )}
                  </button>
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* Subscription & Controls */}
        <div className="space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <h2 className="text-sm font-semibold text-white">Plan & Lifecycle</h2>
          <dl className="space-y-2.5 text-xs">
            <div>
              <dt className="text-zinc-400">Paid Until / Trial Ends</dt>
              <dd className="font-mono text-zinc-100">{shop.paidUntil ?? shop.trialEndsAt ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-zinc-400">Sync State</dt>
              <dd className="text-zinc-100">
                {shop.syncState}{' '}
                {shop.lastSyncError && (
                  <span className="text-red-400">({shop.lastSyncError})</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-zinc-400">Assigned Plan</dt>
              <dd className="mt-1">
                <select
                  value={shop.planId ?? ''}
                  disabled={changePlanMutation.isPending}
                  onChange={(e) => {
                    if (e.target.value) changePlanMutation.mutate(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-1.5 text-xs text-white"
                >
                  <option value="">Unassigned</option>
                  {(plansQuery.data?.plans ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatPkr(p.pricePaisa)})
                    </option>
                  ))}
                </select>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setNextStatus(shop.status === 'active' ? 'suspended' : 'active');
                setStatusModalOpen(true);
              }}
              className="rounded-lg border border-[#24242E] bg-[#15151B] px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Change Status
            </button>

            {shop.syncState === 'error' && shop.status !== 'provisioning' && (
              <button
                type="button"
                onClick={() => retryMutation.mutate()}
                className="inline-flex items-center gap-1 rounded-lg border border-red-800 bg-red-950/60 px-3 py-1.5 text-xs text-red-200"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry Sync</span>
              </button>
            )}

            {!shop.isProtected && (
              <button
                type="button"
                onClick={() => resetPasswordMutation.mutate()}
                disabled={resetPasswordMutation.isPending}
                className="inline-flex items-center gap-1 rounded-lg border border-[#24242E] bg-[#15151B] px-3 py-1.5 text-xs text-zinc-200 hover:bg-zinc-800"
              >
                <KeyRound className="h-3 w-3" />
                <span>Reset Owner Password</span>
              </button>
            )}
          </div>
          {shop.isProtected && (
            <p className="text-[11px] text-amber-300/90">
              Password reset is disabled for protected live shops.
            </p>
          )}
        </div>

        {/* Live Telemetry */}
        <div className="space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
          <h2 className="text-sm font-semibold text-white">Live Product Metrics</h2>
          {liveQuery.isLoading && <p className="text-xs text-zinc-400">Fetching live counts...</p>}
          {liveQuery.isError && (
            <p className="text-xs text-zinc-400">Live product telemetry currently unavailable.</p>
          )}
          {liveQuery.data && (
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-[#050507] p-3">
                <dt className="text-zinc-400">Users</dt>
                <dd className="mt-1 font-mono text-lg font-semibold text-white">
                  {liveQuery.data.stats.usersCount}
                </dd>
              </div>
              <div className="rounded-lg bg-[#050507] p-3">
                <dt className="text-zinc-400">Catalog / Orders</dt>
                <dd className="mt-1 font-mono text-lg font-semibold text-white">
                  {liveQuery.data.stats.catalogOrOrdersCount}
                </dd>
              </div>
              <div className="rounded-lg bg-[#050507] p-3">
                <dt className="text-zinc-400">30d Sales</dt>
                <dd className="mt-1 font-mono text-lg font-semibold text-white">
                  {liveQuery.data.stats.salesLast30Days}
                </dd>
              </div>
              <div className="rounded-lg bg-[#050507] p-3">
                <dt className="text-zinc-400">Last Activity</dt>
                <dd className="mt-1 text-xs text-zinc-200">
                  {liveQuery.data.stats.lastActivityAt
                    ? new Date(liveQuery.data.stats.lastActivityAt).toLocaleDateString()
                    : '—'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      {/* Payments for this shop */}
      <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-5">
        <h2 className="text-sm font-semibold text-white">Payment History</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#24242E] text-zinc-400">
              <tr>
                <th className="py-2 pr-4">Invoice</th>
                <th className="py-2 pr-4">Period</th>
                <th className="py-2 pr-4">Amount</th>
                <th className="py-2 pr-4">Method</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#24242E]">
              {(paymentsQuery.data?.payments ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-zinc-500">
                    No payments recorded for this shop yet.
                  </td>
                </tr>
              )}
              {(paymentsQuery.data?.payments ?? []).map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-4 font-mono text-white">{p.invoiceNo}</td>
                  <td className="py-2.5 pr-4 font-mono text-zinc-300">
                    {p.periodFrom} → {p.periodTo}
                  </td>
                  <td className="py-2.5 pr-4 font-mono text-zinc-200">{formatPkr(p.amountPaisa)}</td>
                  <td className="py-2.5 pr-4 uppercase text-zinc-300">{p.method}</td>
                  <td className="py-2.5 pr-4">
                    {p.voidedAt ? (
                      <span className="text-red-400">Voided</span>
                    ) : (
                      <span className="text-emerald-400">Paid</span>
                    )}
                  </td>
                  <td className="py-2.5">
                    <Link to={`/receipts/${p.id}`} className="text-[#CF0E21] hover:underline">
                      View Receipt
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Status Change Modal */}
      {statusModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#24242E] bg-[#0E0E12] p-6">
            <h2 className="text-base font-semibold text-white">Change Shop Status</h2>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-zinc-300">New Status</label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as ShopStatus)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
                >
                  <option value="active">Active</option>
                  <option value="trial">Trial</option>
                  <option value="pending">Pending</option>
                  <option value="suspended">Suspended</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-300">Reason *</label>
                <input
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Overdue subscription / customer request"
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
                />
              </div>
              {shop.isProtected && (
                <div>
                  <label className="block text-xs text-amber-300">
                    Protected Shop Confirmation: type &ldquo;{shop.name}&rdquo;
                  </label>
                  <input
                    value={confirmName}
                    onChange={(e) => setConfirmName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-amber-700/60 bg-[#050507] px-3 py-2 text-sm text-white"
                  />
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalOpen(false)}
                className="rounded-lg border border-[#24242E] px-4 py-2 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusReason.trim().length < 3 || changeStatusMutation.isPending}
                onClick={() => changeStatusMutation.mutate()}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Confirm Change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* One-time Reset Password Modal */}
      {resetPasswordResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#24242E] bg-[#0E0E12] p-6">
            <h2 className="text-base font-semibold text-white">Temporary Owner Password</h2>
            <p className="mt-1 text-xs text-amber-300">
              Previous sessions were revoked. Share this temporary password once:
            </p>
            <div className="mt-4 rounded-lg border border-[#24242E] bg-[#050507] p-3 font-mono text-sm text-white">
              {resetPasswordResult}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setResetPasswordResult(null)}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
