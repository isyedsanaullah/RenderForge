import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '../lib/api';
import { formatPkr, rupeesToPaisa, slugifyShopName } from '../lib/format';
import type { PlanDto, ProductKey } from '../types/api';

export function PlansPage() {
  const queryClient = useQueryClient();
  const [productFilter, setProductFilter] = useState<'' | ProductKey>('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<PlanDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal form fields
  const [product, setProduct] = useState<ProductKey>('kap');
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [priceRupees, setPriceRupees] = useState('5000');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [limitA, setLimitA] = useState(''); // maxEmployees or maxStaff
  const [limitB, setLimitB] = useState(''); // maxProducts or maxPrinters

  const qs = productFilter ? `?product=${productFilter}` : '';
  const plansQuery = useQuery({
    queryKey: ['plans', productFilter],
    queryFn: () => apiFetch<{ plans: PlanDto[] }>(`/api/plans${qs}`),
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const numA = limitA.trim() !== '' ? Number(limitA) : undefined;
      const numB = limitB.trim() !== '' ? Number(limitB) : undefined;
      const activeProduct = editingPlan ? editingPlan.product : product;
      const limits =
        activeProduct === 'kap'
          ? {
              ...(numA !== undefined ? { maxEmployees: numA } : {}),
              ...(numB !== undefined ? { maxProducts: numB } : {}),
            }
          : {
              ...(numA !== undefined ? { maxStaff: numA } : {}),
              ...(numB !== undefined ? { maxPrinters: numB } : {}),
            };

      if (editingPlan) {
        return apiFetch(`/api/plans/${editingPlan.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: name.trim(),
            pricePaisa: rupeesToPaisa(priceRupees),
            billingCycle,
            limits,
          }),
        });
      }

      return apiFetch('/api/plans', {
        method: 'POST',
        body: JSON.stringify({
          product,
          slug: slug.trim() || slugifyShopName(name),
          name: name.trim(),
          pricePaisa: rupeesToPaisa(priceRupees),
          billingCycle,
          limits,
        }),
      });
    },
    onSuccess: () => {
      setModalOpen(false);
      setEditingPlan(null);
      setErrorMsg(null);
      void queryClient.invalidateQueries({ queryKey: ['plans'] });
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Save failed'),
  });

  const toggleMutation = useMutation({
    mutationFn: (plan: PlanDto) =>
      apiFetch(`/api/plans/${plan.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !plan.isActive }),
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['plans'] }),
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Toggle failed'),
  });

  function openCreate() {
    setEditingPlan(null);
    setProduct('kap');
    setName('');
    setSlug('');
    setPriceRupees('5000');
    setBillingCycle('monthly');
    setLimitA('');
    setLimitB('');
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(plan: PlanDto) {
    setEditingPlan(plan);
    setProduct(plan.product);
    setName(plan.name);
    setSlug(plan.slug);
    setPriceRupees(String(plan.pricePaisa / 100));
    setBillingCycle(plan.billingCycle);
    if (plan.product === 'kap') {
      setLimitA(plan.limits.maxEmployees !== undefined ? String(plan.limits.maxEmployees) : '');
      setLimitB(plan.limits.maxProducts !== undefined ? String(plan.limits.maxProducts) : '');
    } else {
      setLimitA(plan.limits.maxStaff !== undefined ? String(plan.limits.maxStaff) : '');
      setLimitB(plan.limits.maxPrinters !== undefined ? String(plan.limits.maxPrinters) : '');
    }
    setErrorMsg(null);
    setModalOpen(true);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  const plans = plansQuery.data?.plans ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Subscription Plans</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Configure PKR pricing, billing cycles, and product usage limits.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>New Plan</span>
        </button>
      </div>

      <div className="flex gap-2">
        {(['', 'kap', 'printq'] as const).map((p) => (
          <button
            key={p || 'all'}
            type="button"
            onClick={() => setProductFilter(p)}
            className={`rounded-lg border px-3.5 py-1.5 text-xs font-medium ${
              productFilter === p
                ? 'border-[#CF0E21] bg-[#CF0E21] text-white'
                : 'border-[#24242E] bg-[#0E0E12] text-zinc-300 hover:bg-[#15151B]'
            }`}
          >
            {p === '' ? 'All Products' : p.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#24242E] bg-[#0E0E12]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#24242E] bg-[#15151B] text-xs uppercase text-zinc-400">
            <tr>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Product</th>
              <th className="px-4 py-3">Price</th>
              <th className="px-4 py-3">Cycle</th>
              <th className="px-4 py-3">Limits</th>
              <th className="px-4 py-3">State</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#24242E]">
            {plansQuery.isLoading && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-zinc-400">
                  Loading plans...
                </td>
              </tr>
            )}
            {!plansQuery.isLoading && plans.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-zinc-400">
                  No plans created yet.
                </td>
              </tr>
            )}
            {plans.map((plan) => (
              <tr key={plan.id} className="hover:bg-[#15151B]/50">
                <td className="px-4 py-3">
                  <p className="font-semibold text-white">{plan.name}</p>
                  <p className="font-mono text-[11px] text-zinc-400">{plan.slug}</p>
                </td>
                <td className="px-4 py-3 font-mono text-xs uppercase text-zinc-300">
                  {plan.product}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-white">
                  {formatPkr(plan.pricePaisa)}
                </td>
                <td className="px-4 py-3 text-xs capitalize text-zinc-300">{plan.billingCycle}</td>
                <td className="px-4 py-3 font-mono text-xs text-zinc-400">
                  {Object.keys(plan.limits).length > 0 ? JSON.stringify(plan.limits) : 'Unlimited'}
                </td>
                <td className="px-4 py-3 text-xs">
                  {plan.isActive ? (
                    <span className="rounded-full bg-emerald-950/60 px-2.5 py-0.5 text-emerald-300 ring-1 ring-emerald-700/50">
                      Active
                    </span>
                  ) : (
                    <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-zinc-400 ring-1 ring-zinc-700">
                      Inactive
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(plan)}
                      className="inline-flex items-center gap-1 rounded border border-[#24242E] px-2.5 py-1 text-xs text-zinc-200 hover:bg-zinc-800"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleMutation.mutate(plan)}
                      className="rounded border border-[#24242E] px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
                    >
                      {plan.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md space-y-4 rounded-xl border border-[#24242E] bg-[#0E0E12] p-6"
          >
            <h2 className="text-base font-semibold text-white">
              {editingPlan ? `Edit Plan — ${editingPlan.name}` : 'Create Subscription Plan'}
            </h2>

            {!editingPlan && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-zinc-300">Product</label>
                  <select
                    value={product}
                    onChange={(e) => setProduct(e.target.value as ProductKey)}
                    className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
                  >
                    <option value="kap">KAP</option>
                    <option value="printq">PrintQ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-zinc-300">Slug</label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="starter-monthly"
                    className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-300">Plan Name</label>
              <input
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (!editingPlan && !slug) setSlug(slugifyShopName(e.target.value));
                }}
                placeholder="Starter Monthly"
                className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-zinc-300">Price (PKR Rupees)</label>
                <input
                  required
                  type="number"
                  min={0}
                  step="1"
                  value={priceRupees}
                  onChange={(e) => setPriceRupees(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300">Billing Cycle</label>
                <select
                  value={billingCycle}
                  onChange={(e) => setBillingCycle(e.target.value as 'monthly' | 'yearly')}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white"
                >
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-zinc-300">
                  {product === 'kap' ? 'Max Employees (blank = unlim.)' : 'Max Staff'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={limitA}
                  onChange={(e) => setLimitA(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-300">
                  {product === 'kap' ? 'Max Products (blank = unlim.)' : 'Max Printers'}
                </label>
                <input
                  type="number"
                  min={0}
                  value={limitB}
                  onChange={(e) => setLimitB(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
                {errorMsg}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-[#24242E] px-4 py-2 text-xs text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saveMutation.isPending}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
              >
                {saveMutation.isPending ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
