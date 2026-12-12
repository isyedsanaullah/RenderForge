import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, Copy, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router';
import { ApiError, apiFetch } from '../lib/api';
import { buildWelcomeMessage, formatPkr, slugifyShopName } from '../lib/format';
import type { DashboardDto, PlanDto, ProductKey, ShopDto } from '../types/api';

interface CreatedShopResult {
  shop: ShopDto;
  loginUrl: string;
  temporaryPassword: string;
}

const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_LOGO_SIZE = 1024 * 1024;

export function NewShopPage() {
  const queryClient = useQueryClient();
  const [product, setProduct] = useState<ProductKey>('kap');
  const [companyName, setCompanyName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [cnic, setCnic] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [planId, setPlanId] = useState('');
  const [status, setStatus] = useState<'active' | 'trial' | 'pending'>('active');
  const [trialDays, setTrialDays] = useState(14);
  const [mongoUri, setMongoUri] = useState('');
  const [dbLabel, setDbLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<CreatedShopResult | null>(null);
  const [copiedWelcome, setCopiedWelcome] = useState(false);

  const dashboardQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: () => apiFetch<DashboardDto>('/api/dashboard'),
  });

  const plansQuery = useQuery({
    queryKey: ['plans', product, 'active'],
    queryFn: () =>
      apiFetch<{ plans: PlanDto[] }>(`/api/plans?product=${product}&activeOnly=true`),
  });

  const printqConfigured =
    dashboardQuery.data?.products.find((p) => p.product === 'printq')?.configured ?? false;
  const plans = plansQuery.data?.plans ?? [];

  function handleNameChange(value: string) {
    setCompanyName(value);
    if (!slugEdited) {
      setSlug(slugifyShopName(value));
    }
  }

  async function handleLogoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoError(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setLogoError('Only PNG, JPEG, or WebP images are allowed.');
      return;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setLogoError('Logo image must be 1 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setLogoUploading(true);
    try {
      const res = await apiFetch<{ logoUrl: string }>('/api/uploads/logo', {
        method: 'POST',
        body: formData,
      });
      setLogoUrl(res.logoUrl);
    } catch (err) {
      setLogoError(err instanceof ApiError ? err.message : 'Logo upload failed');
    } finally {
      setLogoUploading(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    if (!logoUrl) {
      setSubmitError('Please upload a shop logo first.');
      return;
    }

    const activePlanId = planId || plans[0]?.id || '';
    if (!activePlanId) {
      setSubmitError('Create and select an active plan for this product first.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<CreatedShopResult>('/api/shops', {
        method: 'POST',
        body: JSON.stringify({
          product,
          slug: slug.trim(),
          companyName: companyName.trim(),
          ownerName: ownerName.trim(),
          cnic: cnic.trim(),
          ownerPhone: ownerPhone.trim(),
          ownerEmail: ownerEmail.trim(),
          logoUrl,
          planId: activePlanId,
          status,
          trialDays: status === 'trial' ? Number(trialDays) || 14 : undefined,
          mongoUri: product === 'kap' ? mongoUri.trim() : undefined,
          dbLabel: dbLabel.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      setCreatedResult(res);
      setMongoUri('');
      void queryClient.invalidateQueries({ queryKey: ['shops'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      setSubmitError(err instanceof ApiError ? err.message : 'Failed to create shop');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyWelcome() {
    if (!createdResult) return;
    const text = buildWelcomeMessage({
      companyName: createdResult.shop.name,
      loginUrl: createdResult.loginUrl,
      ownerEmail: createdResult.shop.ownerEmail,
      temporaryPassword: createdResult.temporaryPassword,
    });
    await navigator.clipboard.writeText(text);
    setCopiedWelcome(true);
    setTimeout(() => setCopiedWelcome(false), 2500);
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link
          to="/shops"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to Shops</span>
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-white">Onboard New Tenant Shop</h1>
        <p className="mt-1 text-sm text-zinc-400">
          CNIC is encrypted in RenderForge PostgreSQL only and never sent to product databases.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl border border-[#24242E] bg-[#0E0E12] p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">Product *</label>
            <select
              value={product}
              onChange={(e) => {
                setProduct(e.target.value as ProductKey);
                setPlanId('');
              }}
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            >
              <option value="kap">KAP Inventory & POS</option>
              <option value="printq" disabled={!printqConfigured}>
                PrintQ SaaS {!printqConfigured ? '(Not connected)' : ''}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Subscription Plan *</label>
            <select
              value={planId || plans[0]?.id || ''}
              onChange={(e) => setPlanId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            >
              {plans.length === 0 && <option value="">No active plans for {product}</option>}
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatPkr(p.pricePaisa)}/{p.billingCycle}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Company / Shop Name *
            </label>
            <input
              required
              value={companyName}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="Al-Noor Auto Parts"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Subdomain Slug *</label>
            <input
              required
              value={slug}
              onChange={(e) => {
                setSlugEdited(true);
                setSlug(e.target.value.toLowerCase());
              }}
              placeholder="al-noor"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
            {slug && (
              <p className="mt-1 font-mono text-[11px] text-zinc-400">
                Origin preview: https://{slug}.{product}.renderforge.pk
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">Owner Full Name *</label>
            <input
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Usman Tariq"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Owner CNIC * (XXXXX-XXXXXXX-X)
            </label>
            <input
              required
              value={cnic}
              onChange={(e) => setCnic(e.target.value)}
              placeholder="35201-1234567-1"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Owner Phone * (WhatsApp)
            </label>
            <input
              required
              value={ownerPhone}
              onChange={(e) => setOwnerPhone(e.target.value)}
              placeholder="0300-1234567"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300">Owner Login Email *</label>
            <input
              required
              type="email"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="owner@alnoor.pk"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>
        </div>

        {/* Shop Logo Upload */}
        <div className="rounded-xl border border-[#24242E] bg-[#050507] p-4">
          <label className="block text-xs font-medium text-zinc-300">
            Shop Logo * (PNG/JPEG/WebP, max 1 MB)
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Uploaded shop logo preview"
                className="h-14 w-14 rounded-lg border border-[#24242E] object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-dashed border-[#24242E] text-xs text-zinc-500">
                Logo
              </div>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#24242E] bg-[#0E0E12] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#15151B]">
              <Upload className="h-3.5 w-3.5" />
              <span>{logoUploading ? 'Uploading...' : logoUrl ? 'Replace Logo' : 'Upload Logo'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleLogoChange(e)}
                className="sr-only"
              />
            </label>
          </div>
          {logoError && <p className="mt-2 text-xs text-red-400">{logoError}</p>}
        </div>

        {product === 'kap' && (
          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Shop Atlas MongoDB URI * (forwarded once to KAP, never saved in Panel Postgres)
            </label>
            <input
              required
              type="password"
              value={mongoUri}
              onChange={(e) => setMongoUri(e.target.value)}
              placeholder="mongodb+srv://user:pass@cluster.mongodb.net/kap_alnoor"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 font-mono text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-zinc-300">Initial Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'active' | 'trial' | 'pending')}
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            >
              <option value="active">Active</option>
              <option value="trial">Trial</option>
              <option value="pending">Pending</option>
            </select>
          </div>

          {status === 'trial' && (
            <div>
              <label className="block text-xs font-medium text-zinc-300">Trial Days</label>
              <input
                type="number"
                min={1}
                max={365}
                value={trialDays}
                onChange={(e) => setTrialDays(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-zinc-300">
              Atlas Account Note (dbLabel)
            </label>
            <input
              value={dbLabel}
              onChange={(e) => setDbLabel(e.target.value)}
              placeholder="atlas-owner-alnoor"
              className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-zinc-300">Internal Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#24242E] bg-[#050507] px-3 py-2 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
          />
        </div>

        {submitError && (
          <p className="rounded-lg border border-red-900 bg-red-950/50 px-3 py-2 text-xs text-red-300">
            {submitError}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Link
            to="/shops"
            className="rounded-lg border border-[#24242E] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || logoUploading}
            className="rounded-lg bg-[#CF0E21] px-5 py-2 text-xs font-semibold text-white hover:bg-red-600 disabled:opacity-50"
          >
            {submitting ? 'Provisioning Shop...' : 'Create & Provision Shop'}
          </button>
        </div>
      </form>

      {/* One-time temporary password modal */}
      {createdResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#24242E] bg-[#0E0E12] p-6">
            <h2 className="text-lg font-semibold text-white">Shop Created & Provisioned</h2>
            <p className="mt-1 text-xs text-amber-300">
              Save or send the temporary password now. It cannot be viewed again.
            </p>

            <div className="mt-4 space-y-2 rounded-xl border border-[#24242E] bg-[#050507] p-4 font-mono text-xs text-zinc-200">
              <p>Shop: {createdResult.shop.name}</p>
              <p>Login URL: {createdResult.loginUrl}</p>
              <p>Email: {createdResult.shop.ownerEmail}</p>
              <p>Temp Password: {createdResult.temporaryPassword}</p>
            </div>

            <div className="mt-5 flex flex-wrap justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWelcome()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#24242E] bg-[#15151B] px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
              >
                {copiedWelcome ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedWelcome ? 'Copied Welcome Text' : 'Copy WhatsApp Welcome'}</span>
              </button>

              <Link
                to={`/shops/${createdResult.shop.id}`}
                className="rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-red-600"
              >
                Open Shop Details
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
