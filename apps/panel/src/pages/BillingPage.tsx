import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Plus, Receipt } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, apiFetch } from '../lib/api';
import {
  addCyclePeriodEnd,
  addDaysYyyyMmDd,
  formatPkr,
  getPktTodayClient,
  rupeesToPaisa,
} from '../lib/format';
import type { PaymentDto, ShopDto } from '../types/api';

type Method = PaymentDto['method'];

export function BillingPage() {
  const [searchParams] = useSearchParams();
  const initialShopId = searchParams.get('shopId') ?? '';
  const queryClient = useQueryClient();

  const [shopFilter, setShopFilter] = useState(initialShopId);
  const [includeVoided, setIncludeVoided] = useState(true);
  const [recordOpen, setRecordOpen] = useState(Boolean(initialShopId));
  const [voidTarget, setVoidTarget] = useState<PaymentDto | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Payment modal fields
  const [selectedShopId, setSelectedShopId] = useState(initialShopId);
  const [amountRupees, setAmountRupees] = useState('');
  const [method, setMethod] = useState<Method>('jazzcash');
  const [reference, setReference] = useState('');
  const [periodFrom, setPeriodFrom] = useState(getPktTodayClient());
  const [periodTo, setPeriodTo] = useState(addCyclePeriodEnd(getPktTodayClient(), 'monthly'));
  const [notes, setNotes] = useState('');

  const shopsQuery = useQuery({
    queryKey: ['shops', 'all-for-billing'],
    queryFn: () => apiFetch<{ shops: ShopDto[] }>('/api/shops'),
  });

  const params = new URLSearchParams();
  if (shopFilter) params.set('shopId', shopFilter);
  if (includeVoided) params.set('includeVoided', 'true');
  const qs = params.toString();

  const paymentsQuery = useQuery({
    queryKey: ['payments', shopFilter, includeVoided],
    queryFn: () => apiFetch<{ payments: PaymentDto[] }>(`/api/payments${qs ? `?${qs}` : ''}`),
  });

  const shopList = shopsQuery.data?.shops ?? [];

  function applyShopDefaults(shop: ShopDto | undefined) {
    if (!shop) return;
    const today = getPktTodayClient();
    const candidateFrom = shop.paidUntil ? addDaysYyyyMmDd(shop.paidUntil, 1) : today;
    const from = candidateFrom > today ? candidateFrom : today;
    const cycle = shop.plan?.billingCycle ?? 'monthly';
    setPeriodFrom(from);
    setPeriodTo(addCyclePeriodEnd(from, cycle));
    if (shop.plan?.pricePaisa) {
      setAmountRupees(String(shop.plan.pricePaisa / 100));
    }
  }

  useEffect(() => {
    if (initialShopId && shopList.length > 0) {
      applyShopDefaults(shopList.find((s) => s.id === initialShopId));
    }
  }, [initialShopId, shopList]);

  const recordMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          shopId: selectedShopId,
          amountPaisa: rupeesToPaisa(amountRupees),
          method,
          reference: reference.trim() || null,
          periodFrom,
          periodTo,
          notes: notes.trim() || null,
        }),
      }),
    onSuccess: () => {
      setRecordOpen(false);
      setReference('');
      setNotes('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Failed to record payment'),
  });

  const voidMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/payments/${voidTarget!.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ voidReason: voidReason.trim() }),
      }),
    onSuccess: () => {
      setVoidTarget(null);
      setVoidReason('');
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['payments'] });
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Void failed'),
  });

  function openNewPayment() {
    const first = shopList.find((s) => s.id === (shopFilter || selectedShopId)) ?? shopList[0];
    if (first) {
      setSelectedShopId(first.id);
      applyShopDefaults(first);
    }
    setErrorMsg(null);
    setRecordOpen(true);
  }

  function handleRecordSubmit(e: FormEvent) {
    e.preventDefault();
    recordMutation.mutate();
  }

  const payments = paymentsQuery.data?.payments ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Billing & Invoices</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Record manual PKR payments, generate RF invoices, and manage voids.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewPayment}
          className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Record Payment</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#24242E] bg-[#0E0E12] p-4">
        <select
          value={shopFilter}
          onChange={(e) => setShopFilter(e.target.value)}
          className="rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-xs text-white"
        >
          <option value="">All Shops</option>
          {shopList.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name} ({s.product.toUpperCase()})
            </option>
          ))}
        </select>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={includeVoided}
            onChange={(e) => setIncludeVoided(e.target.checked)}
            className="accent-[#CF0E21]"
          />
          <span>Show voided invoices</span>
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Invoice</th>
              <th className="px-4 py-3">Shop</th>
              <th className="px-4 py-3">Period Covered</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Method / TID</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {paymentsQuery.isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-400">
                  Loading invoices...
                </td>
              </tr>
            )}
            {!paymentsQuery.isLoading && payments.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-xs text-zinc-400">
                  No payments recorded yet.
                </td>
              </tr>
            )}
            {payments.map((p) => (
              <tr key={p.id} className="hover:bg-[#15151B]/50">
                <td className="px-4 py-3">
                  <p className="font-mono text-xs font-semibold text-white">{p.invoiceNo}</p>
                  {p.voidedAt && (
                    <span className="inline-block rounded bg-red-950/70 px-1.5 py-0.5 text-[10px] text-red-300">
                      VOIDED
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Link
                    to={`/shops/${p.shop.id}`}
                    className="text-xs font-medium text-zinc-200 hover:text-white"
                  >
                    {p.shop.name}
                  </Link>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-300">
                  {p.periodFrom} → {p.periodTo}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-white">
                  {formatPkr(p.amountPaisa)}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-300">
                  <span className="uppercase">{p.method}</span>
                  {p.reference && <span className="ml-2 font-mono text-zinc-400">{p.reference}</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Link
                      to={`/receipts/${p.id}`}
                      className="inline-flex items-center gap-1 rounded border border-[#24242E] px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      <Receipt className="h-3 w-3" />
                      <span>Receipt</span>
                    </Link>

                    {!p.voidedAt && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTarget(p);
                          setVoidReason('');
                          setErrorMsg(null);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-red-900/60 px-2.5 py-1 text-xs text-red-300 hover:bg-red-950/60"
                      >
                        <Ban className="h-3 w-3" />
                        <span>Void</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Record Payment Modal */}
      {recordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleRecordSubmit}
            className="w-full max-w-md space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-6"
          >
            <h2 className="text-base font-semibold text-white">Record Subscription Payment</h2>

            <div>
              <label className="block text-xs text-zinc-300">Shop *</label>
              <select
                required
                value={selectedShopId}
                onChange={(e) => {
                  setSelectedShopId(e.target.value);
                  applyShopDefaults(shopList.find((s) => s.id === e.target.value));
                }}
                className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
              >
                <option value="">Select shop...</option>
                {shopList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.product.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-zinc-300">Amount (PKR Rupees) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  step="1"
                  value={amountRupees}
                  onChange={(e) => setAmountRupees(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-300">Method *</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value as Method)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
                >
                  <option value="jazzcash">JazzCash</option>
                  <option value="easypaisa">Easypaisa</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="raast">Raast</option>
                  <option value="cash">Cash</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-300">Transaction Reference / TID</label>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="TID-123456"
                className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-zinc-300">Period From *</label>
                <input
                  required
                  type="date"
                  value={periodFrom}
                  onChange={(e) => setPeriodFrom(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300">Period To *</label>
                <input
                  required
                  type="date"
                  value={periodTo}
                  onChange={(e) => setPeriodTo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-300">Notes</label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
              />
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRecordOpen(false)}
                className="rounded-lg border border-[#24242E] px-4 py-2 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={recordMutation.isPending || !selectedShopId}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {recordMutation.isPending ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Void Payment Modal */}
      {voidTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-6">
            <h2 className="text-base font-semibold text-white">
              Void Invoice {voidTarget.invoiceNo}
            </h2>
            <p className="text-xs text-zinc-400">
              Voiding recalculates {voidTarget.shop.name}&apos;s paid-until date automatically.
            </p>
            <input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Reason for voiding (min 3 chars)"
              className="w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
            />
            {errorMsg && (
              <p className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                {errorMsg}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="rounded-lg border border-[#24242E] px-4 py-2 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={voidReason.trim().length < 3 || voidMutation.isPending}
                onClick={() => voidMutation.mutate()}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                Confirm Void
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
