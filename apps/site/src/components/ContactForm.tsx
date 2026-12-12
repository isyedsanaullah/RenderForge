'use client';

import { MessageSquare, Send } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { SITE_PROFILE } from '@/content/site';

export function ContactForm({ defaultProduct = '' }: { defaultProduct?: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [product, setProduct] = useState(defaultProduct);
  const [message, setMessage] = useState('');
  const [companyWebsite, setCompanyWebsite] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    if (defaultProduct) setProduct(defaultProduct);
  }, [defaultProduct]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus('submitting');
    setFeedback('');

    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          email,
          phone: phone || undefined,
          company: company || undefined,
          product: product || undefined,
          message,
          company_website: companyWebsite,
        }),
      });

      const body = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setStatus('error');
        setFeedback(body.error ?? 'Could not send message. Please try WhatsApp below.');
        return;
      }

      setStatus('success');
      setFeedback('Inquiry received! Sanaullah will reply within 24 hours.');
      setName('');
      setEmail('');
      setPhone('');
      setCompany('');
      setMessage('');
    } catch {
      setStatus('error');
      setFeedback('Network error. Please use WhatsApp or direct email below.');
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-[#1F1F26] bg-[#0E0E12] p-6 sm:p-8"
    >
      {/* Honeypot hidden from real visitors */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="company_website">Company Website</label>
        <input
          id="company_website"
          name="company_website"
          tabIndex={-1}
          autoComplete="off"
          value={companyWebsite}
          onChange={(e) => setCompanyWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="block text-xs font-medium text-zinc-300">
            Full Name *
          </label>
          <input
            id="contact-name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tariq Mahmood"
            className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="contact-email" className="block text-xs font-medium text-zinc-300">
            Email *
          </label>
          <input
            id="contact-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="contact-phone" className="block text-xs font-medium text-zinc-300">
            Phone / WhatsApp
          </label>
          <input
            id="contact-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+92 300 0000000"
            className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="contact-company" className="block text-xs font-medium text-zinc-300">
            Company / Shop Name
          </label>
          <input
            id="contact-company"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Al-Noor Traders"
            className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="contact-product" className="block text-xs font-medium text-zinc-300">
            Topic / Product
          </label>
          <select
            id="contact-product"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white focus:border-[#CF0E21] focus:outline-none"
          >
            <option value="">General Engineering</option>
            <option value="kap">KAP Inventory & POS</option>
            <option value="printq">PrintQ Print Shop SaaS</option>
            <option value="custom">Custom SaaS / ERP Build</option>
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="block text-xs font-medium text-zinc-300">
          Project or Demo Details *
        </label>
        <textarea
          id="contact-message"
          required
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell us about your shop workflow, product demo request, or custom software scope..."
          className="mt-1.5 w-full rounded-lg border border-[#1F1F26] bg-[#050507] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-[#CF0E21] focus:outline-none"
        />
      </div>

      {feedback && (
        <p
          role="status"
          className={`rounded-lg border px-3.5 py-2.5 text-sm ${
            status === 'success'
              ? 'border-emerald-800 bg-emerald-950/50 text-emerald-300'
              : 'border-red-900 bg-red-950/50 text-red-300'
          }`}
        >
          {feedback}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={status === 'submitting'}
          className="inline-flex items-center gap-2 rounded-lg bg-[#CF0E21] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#E6192E] disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{status === 'submitting' ? 'Sending...' : 'Send Message'}</span>
        </button>

        <a
          href={SITE_PROFILE.whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-[#1F1F26] bg-[#050507] px-4 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white"
        >
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          <span>Chat on WhatsApp</span>
        </a>
      </div>
    </form>
  );
}

export function ContactFormWithSearchParam() {
  const params = useSearchParams();
  const productParam = params.get('product') ?? '';
  return <ContactForm defaultProduct={productParam} />;
}
