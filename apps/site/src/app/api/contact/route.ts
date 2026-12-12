import { NextResponse } from 'next/server';
import { createSmtpSender, processContactSubmission } from '@/lib/contact';

function getClientIp(request: Request): string {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() || 'unknown';
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON request body' }, { status: 400 });
  }

  try {
    const sendMail = createSmtpSender();
    const result = await processContactSubmission({
      rawBody,
      ip: getClientIp(request),
      sendMail,
    });
    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    console.error('[CONTACT] Failed to send contact email:', err);
    return NextResponse.json(
      { ok: false, error: 'Email service unavailable right now. Please message on WhatsApp.' },
      { status: 500 }
    );
  }
}
