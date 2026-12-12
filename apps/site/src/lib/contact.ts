import nodemailer from 'nodemailer';
import { z } from 'zod';

export const contactPayloadSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address required').max(200),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(120).optional(),
  product: z.string().trim().max(60).optional(),
  message: z.string().trim().min(10, 'Please share at least 10 characters').max(4000),
  company_website: z.string().max(200).optional(),
});

export type ContactPayload = z.infer<typeof contactPayloadSchema>;

export interface EmailMessage {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  text: string;
  html: string;
}

export type SendMailFn = (message: EmailMessage) => Promise<void>;

export class ContactRateLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly maxHits: number;
  private readonly windowMs: number;

  constructor(maxHits = 5, windowMs = 60 * 60_000) {
    this.maxHits = maxHits;
    this.windowMs = windowMs;
  }

  public checkAndRecord(
    ip: string,
    nowMs: number = Date.now()
  ): { allowed: true } | { allowed: false; retryAfterSec: number } {
    const cutoff = nowMs - this.windowMs;
    const recent = (this.hits.get(ip) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxHits) {
      const oldest = recent[0] ?? nowMs;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + this.windowMs - nowMs) / 1000));
      this.hits.set(ip, recent);
      return { allowed: false, retryAfterSec };
    }

    recent.push(nowMs);
    this.hits.set(ip, recent);
    return { allowed: true };
  }
}

export const defaultContactRateLimiter = new ContactRateLimiter(5, 60 * 60_000);

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function createSmtpSender(env: NodeJS.ProcessEnv = process.env): SendMailFn {
  const host = env.SMTP_HOST;
  const user = env.SMTP_USER;
  const pass = env.SMTP_PASS;
  const port = Number(env.SMTP_PORT || 587);

  if (!host || !user || !pass) {
    throw new Error('SMTP configuration (SMTP_HOST, SMTP_USER, SMTP_PASS) is incomplete');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return async (msg: EmailMessage) => {
    await transporter.sendMail(msg);
  };
}

export async function processContactSubmission(input: {
  rawBody: unknown;
  ip: string;
  nowMs?: number;
  rateLimiter?: ContactRateLimiter;
  sendMail: SendMailFn;
  fromEmail?: string;
  toEmail?: string;
}): Promise<{ status: number; body: { ok: true } | { ok: false; error: string } }> {
  const parsed = contactPayloadSchema.safeParse(input.rawBody);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? 'Invalid form submission';
    return { status: 400, body: { ok: false, error: firstIssue } };
  }

  const data = parsed.data;

  // Honeypot: return silent 200 without sending email
  if (data.company_website && data.company_website.trim().length > 0) {
    return { status: 200, body: { ok: true } };
  }

  const limiter = input.rateLimiter ?? defaultContactRateLimiter;
  const limitCheck = limiter.checkAndRecord(input.ip, input.nowMs ?? Date.now());
  if (!limitCheck.allowed) {
    return {
      status: 429,
      body: {
        ok: false,
        error: 'Rate limit exceeded (max 5 inquiries/hour). Please contact us on WhatsApp.',
      },
    };
  }

  const from = input.fromEmail ?? process.env.SMTP_USER ?? 'no-reply@renderforge.pk';
  const to = input.toEmail ?? process.env.CONTACT_TO ?? 'syyedsanaullah@gmail.com';
  const productTag = data.product ? `[${data.product.toUpperCase()}] ` : '';

  const textLines = [
    `Name: ${data.name}`,
    `Email: ${data.email}`,
    data.phone ? `Phone: ${data.phone}` : null,
    data.company ? `Company: ${data.company}` : null,
    data.product ? `Product/Topic: ${data.product}` : null,
    '',
    'Message:',
    data.message,
  ]
    .filter((v): v is string => v !== null)
    .join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;background:#050507;color:#FAFAFA;padding:24px;">
      <div style="max-width:600px;margin:0 auto;border:1px solid #1F1F26;border-radius:12px;background:#0E0E12;padding:24px;">
        <h2 style="margin:0 0 16px;color:#CF0E21;">New RenderForge Inquiry</h2>
        <p><strong>Name:</strong> ${escapeHtml(data.name)}</p>
        <p><strong>Email:</strong> ${escapeHtml(data.email)}</p>
        ${data.phone ? `<p><strong>Phone:</strong> ${escapeHtml(data.phone)}</p>` : ''}
        ${data.company ? `<p><strong>Company:</strong> ${escapeHtml(data.company)}</p>` : ''}
        ${data.product ? `<p><strong>Topic:</strong> ${escapeHtml(data.product)}</p>` : ''}
        <hr style="border-color:#1F1F26;margin:16px 0;" />
        <p style="white-space:pre-wrap;">${escapeHtml(data.message)}</p>
      </div>
    </div>
  `.trim();

  await input.sendMail({
    from,
    to,
    replyTo: data.email,
    subject: `[RenderForge] ${productTag}${data.name}`,
    text: textLines,
    html,
  });

  return { status: 200, body: { ok: true } };
}
