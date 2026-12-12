import type { Metadata } from 'next';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { FLAGSHIP_PRODUCTS } from '@/content/site';

export const metadata: Metadata = {
  title: 'Products',
  description: 'Flagship multi-tenant software built by RenderForge: KAP Inventory POS and PrintQ.',
};

export default function ProductsPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16">
      <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Software Suite</p>
      <h1 className="mt-2 text-4xl font-bold text-white">Flagship Products</h1>
      <p className="mt-3 max-w-2xl text-zinc-400">
        Commercial software systems engineered for reliability, offline resilience, and clean
        multi-shop isolation.
      </p>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        {FLAGSHIP_PRODUCTS.map((product) => (
          <div
            key={product.slug}
            className="flex flex-col justify-between rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-8"
          >
            <div>
              <span className="rounded-full bg-[#CF0E21]/15 px-3 py-1 text-xs font-semibold text-[#E6192E] ring-1 ring-[#CF0E21]/40">
                {product.badge}
              </span>
              <h2 className="mt-4 text-2xl font-bold text-white">{product.name}</h2>
              <p className="mt-2 text-sm text-zinc-300">{product.tagline}</p>
              <p className="mt-4 text-sm leading-relaxed text-zinc-400">{product.summary}</p>

              <ul className="mt-6 space-y-2 text-sm text-zinc-300">
                {product.highlights.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8 flex flex-wrap gap-3 border-t border-[#1F1F26] pt-6">
              <Link
                href={`/products/${product.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1F1F26] bg-[#050507] px-4 py-2.5 text-xs font-semibold text-white hover:border-zinc-600"
              >
                <span>View Architecture</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href={`/contact?product=${product.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#CF0E21] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#E6192E]"
              >
                <span>Request Demo</span>
              </Link>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
