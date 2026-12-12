import { ArrowRight, ArrowUpRight, CheckCircle2, Layers } from 'lucide-react';
import Link from 'next/link';
import { ContactForm } from '@/components/ContactForm';
import {
  BUILD_PROCESS,
  FLAGSHIP_PRODUCTS,
  HERO_METRICS,
  PROJECTS,
  SERVICES,
  SITE_PROFILE,
  SKILLS,
} from '@/content/site';

export default function HomePage() {
  const featuredProjects = PROJECTS.filter((p) => p.featured);

  return (
    <main>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-[#1F1F26]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 opacity-[0.06]"
        >
          <img src="/brand/rf-icon-dark.svg" alt="" className="h-[520px] w-[520px]" />
        </div>

        <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#1F1F26] bg-[#0E0E12] px-3.5 py-1.5 text-xs font-medium text-zinc-300">
            <span className="h-2 w-2 rounded-full bg-[#CF0E21]" />
            <span>
              {SITE_PROFILE.ownerName} • {SITE_PROFILE.role}
            </span>
          </div>

          <h1 className="mt-6 max-w-3xl text-4xl font-bold tracking-tight text-white sm:text-6xl">
            {SITE_PROFILE.headline}
          </h1>

          <p className="mt-6 max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            {SITE_PROFILE.subheadline}
          </p>

          <div className="mt-9 flex flex-wrap gap-4">
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#E6192E]"
            >
              <span>Explore Flagship Products</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/projects"
              className="inline-flex items-center gap-2 rounded-lg border border-[#1F1F26] bg-[#0E0E12] px-5 py-3 text-sm font-semibold text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
            >
              <span>View 8 Case Studies</span>
            </Link>
          </div>

          <dl className="mt-14 grid grid-cols-2 gap-4 border-t border-[#1F1F26] pt-8 sm:grid-cols-4">
            {HERO_METRICS.map((item) => (
              <div key={item.label}>
                <dt className="text-xs uppercase tracking-wider text-zinc-400">{item.label}</dt>
                <dd className="mt-1 font-display text-2xl font-bold text-white">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Flagship Products */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">
              Flagship Software
            </p>
            <h2 className="mt-2 text-3xl font-bold text-white">Products Built by RenderForge</h2>
          </div>
          <Link href="/products" className="text-sm font-medium text-zinc-300 hover:text-white">
            Compare all platforms →
          </Link>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          {FLAGSHIP_PRODUCTS.map((product) => (
            <div
              key={product.slug}
              className="flex flex-col justify-between rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-7"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <span className="rounded-full bg-[#CF0E21]/15 px-3 py-1 text-xs font-semibold text-[#E6192E] ring-1 ring-[#CF0E21]/40">
                    {product.badge}
                  </span>
                  <Layers className="h-5 w-5 text-zinc-500" />
                </div>
                <h3 className="mt-5 text-2xl font-bold text-white">{product.name}</h3>
                <p className="mt-2 text-sm font-medium text-zinc-300">{product.tagline}</p>
                <p className="mt-3 text-sm leading-relaxed text-zinc-400">{product.summary}</p>

                <ul className="mt-5 space-y-2 text-sm text-zinc-300">
                  {product.highlights.map((hl) => (
                    <li key={hl} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7 flex flex-wrap gap-3 border-t border-[#1F1F26] pt-5">
                <Link
                  href={`/products/${product.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F26] bg-[#050507] px-4 py-2 text-xs font-semibold text-white hover:border-zinc-600"
                >
                  <span>Architecture & Specs</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={`/contact?product=${product.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#CF0E21] px-4 py-2 text-xs font-semibold text-white hover:bg-[#E6192E]"
                >
                  <span>Request Demo</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Featured Case Studies */}
      <section className="border-y border-[#1F1F26] bg-[#0E0E12]/50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">
                Selected Work
              </p>
              <h2 className="mt-2 text-3xl font-bold text-white">Featured Case Studies</h2>
            </div>
            <Link href="/projects" className="text-sm font-medium text-zinc-300 hover:text-white">
              Browse all {PROJECTS.length} case studies →
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            {featuredProjects.map((project) => (
              <Link
                key={project.slug}
                href={`/projects/${project.slug}`}
                className="group rounded-2xl border border-[#1F1F26] bg-[#050507] p-6 transition-colors hover:border-[#CF0E21]/60"
              >
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>{project.category}</span>
                  <span className="font-mono">{project.year}</span>
                </div>
                <h3 className="mt-3 flex items-center justify-between text-xl font-semibold text-white group-hover:text-[#E6192E]">
                  <span>{project.title}</span>
                  <ArrowUpRight className="h-4 w-4 text-zinc-400 group-hover:text-[#CF0E21]" />
                </h3>
                <p className="mt-2 text-sm text-zinc-400">{project.summary}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto max-w-6xl px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Capabilities</p>
        <h2 className="mt-2 text-3xl font-bold text-white">Engineering Services</h2>

        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {SERVICES.map((svc) => (
            <div key={svc.id} className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
              <h3 className="text-lg font-semibold text-white">{svc.title}</h3>
              <p className="mt-2 text-sm text-zinc-400">{svc.summary}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {svc.deliverables.map((item) => (
                  <li
                    key={item}
                    className="rounded-md bg-[#050507] px-2.5 py-1 font-mono text-xs text-zinc-300 ring-1 ring-[#1F1F26]"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Skills Matrix */}
      <section className="border-y border-[#1F1F26] bg-[#0E0E12]/50 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Tech Stack</p>
          <h2 className="mt-2 text-3xl font-bold text-white">Core Engineering Stack</h2>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(SKILLS).map(([group, items]) => (
              <div key={group} className="rounded-2xl border border-[#1F1F26] bg-[#050507] p-5">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
                  {group}
                </h3>
                <ul className="mt-4 space-y-3">
                  {items.map((skill) => (
                    <li key={skill.name}>
                      <div className="flex justify-between text-xs text-zinc-300">
                        <span>{skill.name}</span>
                        <span className="font-mono text-zinc-400">{skill.level}%</span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#1F1F26]">
                        <div
                          className="h-full rounded-full bg-[#CF0E21]"
                          style={{ width: `${skill.level}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Build Process */}
      <section className="mx-auto max-w-6xl px-6 py-20">
        <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Methodology</p>
        <h2 className="mt-2 text-3xl font-bold text-white">How Systems Ship Safely</h2>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BUILD_PROCESS.map((phase) => (
            <div key={phase.step} className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
              <span className="font-mono text-sm font-bold text-[#CF0E21]">{phase.step}</span>
              <h3 className="mt-3 text-base font-semibold text-white">{phase.title}</h3>
              <p className="mt-2 text-sm text-zinc-400">{phase.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Inline Contact */}
      <section className="border-t border-[#1F1F26] bg-[#0E0E12]/40 py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-6 lg:grid-cols-5">
          <div className="space-y-4 lg:col-span-2">
            <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">
              Get in Touch
            </p>
            <h2 className="text-3xl font-bold text-white">
              Start a Project or Request a Product Demo
            </h2>
            <p className="text-sm leading-relaxed text-zinc-400">
              Looking to deploy KAP Inventory POS for your shop, license PrintQ, or commission a
              multi-tenant SaaS architecture? Reach out directly.
            </p>
            <div className="space-y-2 pt-2 text-sm text-zinc-300">
              <p>
                Email:{' '}
                <a href={`mailto:${SITE_PROFILE.email}`} className="text-white underline">
                  {SITE_PROFILE.email}
                </a>
              </p>
              <p>WhatsApp: {SITE_PROFILE.phoneDisplay}</p>
              <p>Location: {SITE_PROFILE.location}</p>
            </div>
          </div>

          <div className="lg:col-span-3">
            <ContactForm />
          </div>
        </div>
      </section>
    </main>
  );
}
