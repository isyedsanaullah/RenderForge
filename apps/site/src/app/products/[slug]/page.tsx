import type { Metadata } from 'next';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FLAGSHIP_PRODUCTS } from '@/content/site';

export function generateStaticParams() {
  return FLAGSHIP_PRODUCTS.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = FLAGSHIP_PRODUCTS.find((p) => p.slug === slug);
  if (!product) return { title: 'Product Not Found' };
  return {
    title: product.name,
    description: product.summary,
  };
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = FLAGSHIP_PRODUCTS.find((p) => p.slug === slug);
  if (!product) notFound();

  return (
    <main className="mx-auto max-w-4xl px-6 py-16">
      <Link
        href="/products"
        className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>All products</span>
      </Link>

      <div className="mt-6">
        <span className="rounded-full bg-[#CF0E21]/15 px-3 py-1 text-xs font-semibold text-[#E6192E] ring-1 ring-[#CF0E21]/40">
          {product.badge}
        </span>
        <h1 className="mt-4 text-4xl font-bold text-white">{product.name}</h1>
        <p className="mt-3 text-lg text-zinc-300">{product.tagline}</p>
        <p className="mt-4 text-base leading-relaxed text-zinc-400">{product.summary}</p>
      </div>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
          <h2 className="text-lg font-semibold text-white">Architecture Pillars</h2>
          <ul className="mt-4 space-y-3 text-sm text-zinc-300">
            {product.architecture.map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6">
          <h2 className="text-lg font-semibold text-white">Key Highlights</h2>
          <ul className="mt-4 space-y-3 text-sm text-zinc-300">
            {product.highlights.map((line) => (
              <li key={line} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#CF0E21]" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-xs text-zinc-400">
            Built for: <span className="text-zinc-200">{product.targetAudience}</span>
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        {product.stack.map((tech) => (
          <span
            key={tech}
            className="rounded-md bg-[#0E0E12] px-3 py-1.5 font-mono text-xs text-zinc-300 ring-1 ring-[#1F1F26]"
          >
            {tech}
          </span>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6 sm:flex sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-white">Ready to see {product.name} live?</h3>
          <p className="mt-1 text-sm text-zinc-400">
            Book a guided walkthrough tailored to your business operations.
          </p>
        </div>
        <Link
          href={`/contact?product=${product.slug}`}
          className="mt-4 inline-flex rounded-lg bg-[#CF0E21] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#E6192E] sm:mt-0"
        >
          Request Demo
        </Link>
      </div>
    </main>
  );
}
