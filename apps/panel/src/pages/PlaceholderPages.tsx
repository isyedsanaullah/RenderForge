function SectionCard({
  title,
  description,
  badge,
}: {
  title: string;
  description: string;
  badge?: string;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-white">{title}</h1>
        {badge && (
          <span className="rounded-full border border-[#24242E] bg-[#15151B] px-3 py-1 text-xs text-zinc-300">
            {badge}
          </span>
        )}
      </div>
      <div className="rounded-xl border border-[#24242E] bg-[#0E0E12] p-6 text-sm text-zinc-400">
        {description}
      </div>
    </div>
  );
}

export function DashboardPage() {
  return (
    <SectionCard
      title="Control Plane Overview"
      badge="Phase 3 Shell Ready"
      description="Product health, active shop metrics, CNIC/logo onboarding, and billing alerts will populate here in Phase 4."
    />
  );
}

export function ShopsPage() {
  return (
    <SectionCard
      title="Shops"
      description="Multi-tenant KAP and PrintQ shop onboarding (CNIC, phone, logo upload, Atlas connection) ships in Phase 4."
    />
  );
}

export function BillingPage() {
  return (
    <SectionCard
      title="Billing & Invoices"
      description="PKR payment recording, voiding, and automatic paid_until recalculation ship in Phase 4."
    />
  );
}

export function PlansPage() {
  return (
    <SectionCard
      title="Plans"
      description="Per-product subscription plans and quota limits ship in Phase 4."
    />
  );
}

export function PrintQAgentsPage() {
  return (
    <SectionCard
      title="PrintQ Agents"
      badge="Not connected"
      description="PrintQ is not connected yet. Hostinger shared hosting leaves PrintQ local-only; connecting PRODUCT_PRINTQ_URL later enables live agent heartbeats."
    />
  );
}
