import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ContactFormWithSearchParam } from '@/components/ContactForm';
import { SITE_PROFILE } from '@/content/site';

export const metadata: Metadata = {
  title: 'Contact & Request Demo',
  description: 'Contact RenderForge / Sanaullah for software architecture or product demos.',
};

export default function ContactPage() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-16">
      <div className="grid gap-10 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <p className="font-mono text-xs uppercase tracking-widest text-[#CF0E21]">Contact</p>
          <h1 className="text-4xl font-bold text-white">Let&apos;s Build Something Reliable</h1>
          <p className="text-sm leading-relaxed text-zinc-400">
            Send your project requirements or request a guided walkthrough of KAP Inventory POS or
            PrintQ Smart Print Shop SaaS.
          </p>
          <div className="space-y-2 pt-4 text-sm text-zinc-300">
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
          <Suspense
            fallback={
              <div className="rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-8 text-sm text-zinc-400">
                Loading contact form...
              </div>
            }
          >
            <ContactFormWithSearchParam />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
