import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router';
import { apiFetch } from '../lib/api';
import { formatPkr } from '../lib/format';
import type { PaymentDto } from '../types/api';

export function ReceiptPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: ['payment-receipt', id],
    queryFn: () => apiFetch<{ payment: PaymentDto }>(`/api/payments/${id}`),
    enabled: Boolean(id),
  });

  if (query.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] text-sm text-zinc-400">
        Loading receipt...
      </div>
    );
  }

  const payment = query.data?.payment;
  if (!payment) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#050507] text-sm text-red-400">
        Receipt not found.
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050507] px-4 py-8 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-2xl items-center justify-between print:hidden">
        <Link
          to="/billing"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Billing</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
        >
          <Printer className="h-3.5 w-3.5" />
          <span>Print / Save PDF</span>
        </button>
      </div>

      <article className="relative mx-auto max-w-2xl rounded-xl border border-zinc-200 bg-white p-8 text-zinc-900 shadow-xl print:border-0 print:shadow-none">
        {payment.voidedAt && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 border-4 border-red-600/40 px-8 py-2 text-4xl font-extrabold uppercase tracking-widest text-red-600/40">
              VOIDED
            </span>
          </div>
        )}

        <header className="flex items-start justify-between border-b border-zinc-200 pb-6">
          <div className="flex items-center gap-3">
            <img src="/brand/rf-icon-light.svg" alt="RenderForge" className="h-10 w-10" />
            <div>
              <h1 className="text-lg font-bold tracking-tight text-zinc-900">RenderForge</h1>
              <p className="text-xs text-zinc-500">renderforge.pk · Subscription Receipt</p>
            </div>
          </div>

          <div className="text-right">
            <p className="font-mono text-base font-bold text-zinc-900">{payment.invoiceNo}</p>
            <p className="text-xs text-zinc-500">
              Issued: {new Date(payment.createdAt).toLocaleDateString('en-PK')}
            </p>
          </div>
        </header>

        <section className="mt-6 flex items-center gap-4 rounded-lg bg-zinc-50 p-4">
          {payment.shop.logoUrl ? (
            <img
              src={payment.shop.logoUrl}
              alt={payment.shop.name}
              className="h-12 w-12 rounded-lg border border-zinc-200 object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-zinc-200 bg-white text-xs font-bold text-zinc-500">
              {payment.shop.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-xs uppercase tracking-wider text-zinc-500">Billed To</p>
            <p className="text-base font-semibold text-zinc-900">{payment.shop.name}</p>
            <p className="text-xs text-zinc-600">
              {payment.shop.ownerName ? `${payment.shop.ownerName} · ` : ''}
              {payment.shop.ownerPhone ?? 'Phone not on file'} · {payment.shop.ownerEmail}
            </p>
          </div>
        </section>

        <table className="mt-6 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-xs uppercase text-zinc-500">
              <th className="py-2">Description</th>
              <th className="py-2">Period Covered</th>
              <th className="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-zinc-100">
              <td className="py-4 font-medium text-zinc-900">
                {payment.shop.product.toUpperCase()} SaaS Subscription ({payment.shop.slug})
              </td>
              <td className="py-4 font-mono text-xs text-zinc-700">
                {payment.periodFrom} → {payment.periodTo}
              </td>
              <td className="py-4 text-right font-mono font-semibold text-zinc-900">
                {formatPkr(payment.amountPaisa)}
              </td>
            </tr>
          </tbody>
        </table>

        <dl className="mt-6 grid grid-cols-2 gap-4 text-xs text-zinc-600">
          <div>
            <dt className="font-semibold text-zinc-800">Payment Method</dt>
            <dd className="mt-0.5 uppercase">{payment.method}</dd>
          </div>
          <div>
            <dt className="font-semibold text-zinc-800">Reference / TID</dt>
            <dd className="mt-0.5 font-mono">{payment.reference ?? '—'}</dd>
          </div>
          {payment.notes && (
            <div className="col-span-2">
              <dt className="font-semibold text-zinc-800">Notes</dt>
              <dd className="mt-0.5">{payment.notes}</dd>
            </div>
          )}
          {payment.voidReason && (
            <div className="col-span-2 text-red-700">
              <dt className="font-semibold">Void Reason</dt>
              <dd className="mt-0.5">{payment.voidReason}</dd>
            </div>
          )}
        </dl>

        <footer className="mt-8 border-t border-zinc-200 pt-4 text-center text-[11px] text-zinc-500">
          Thank you for your business. For billing support contact syyedsanaullah@gmail.com.
        </footer>
      </article>
    </div>
  );
}
