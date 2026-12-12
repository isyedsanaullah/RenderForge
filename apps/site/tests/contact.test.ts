import { describe, expect, it, vi } from 'vitest';
import { ContactRateLimiter, processContactSubmission, type EmailMessage } from '../src/lib/contact';

describe('POST /api/contact submission logic', () => {
  it('delivers valid inquiry with replyTo and avoids HTML injection', async () => {
    const sent: EmailMessage[] = [];
    const sendMail = vi.fn(async (msg: EmailMessage) => {
      sent.push(msg);
    });
    const limiter = new ContactRateLimiter(5, 60 * 60_000);

    const res = await processContactSubmission({
      rawBody: {
        name: 'Usman Tariq',
        email: 'usman@alnoor.pk',
        phone: '+923001234567',
        company: 'Al-Noor <Parts>',
        product: 'kap',
        message: 'We want a live demo of KAP inventory POS for 2 branches.',
      },
      ip: '203.0.113.10',
      rateLimiter: limiter,
      sendMail,
      fromEmail: 'bot@renderforge.pk',
      toEmail: 'syyedsanaullah@gmail.com',
    });

    expect(res).toEqual({ status: 200, body: { ok: true } });
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sent[0]?.replyTo).toBe('usman@alnoor.pk');
    expect(sent[0]?.to).toBe('syyedsanaullah@gmail.com');
    expect(sent[0]?.subject).toContain('[KAP]');
    expect(sent[0]?.html).toContain('Al-Noor &lt;Parts&gt;');
  });

  it('silently returns 200 without sending email when honeypot is filled', async () => {
    const sendMail = vi.fn();
    const limiter = new ContactRateLimiter(5, 60 * 60_000);

    const res = await processContactSubmission({
      rawBody: {
        name: 'Spam Bot',
        email: 'bot@spam.example',
        message: 'Buy cheap traffic right now please click here!',
        company_website: 'https://spam.example',
      },
      ip: '203.0.113.20',
      rateLimiter: limiter,
      sendMail,
    });

    expect(res).toEqual({ status: 200, body: { ok: true } });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it('rejects invalid input with 400 and enforces 5 req/hour IP rate limit (429 on 6th)', async () => {
    const sendMail = vi.fn();
    const limiter = new ContactRateLimiter(5, 60 * 60_000);
    const t0 = 1_765_560_000_000;

    const invalidRes = await processContactSubmission({
      rawBody: {
        name: 'A',
        email: 'not-an-email',
        message: 'short',
      },
      ip: '203.0.113.30',
      nowMs: t0,
      rateLimiter: limiter,
      sendMail,
    });
    expect(invalidRes.status).toBe(400);
    expect(sendMail).not.toHaveBeenCalled();

    const validBody = {
      name: 'Customer',
      email: 'cust@example.com',
      message: 'Need a multi-tenant shop demo next week please.',
    };

    for (let i = 0; i < 5; i += 1) {
      const ok = await processContactSubmission({
        rawBody: validBody,
        ip: '203.0.113.30',
        nowMs: t0 + i * 1000,
        rateLimiter: limiter,
        sendMail,
      });
      expect(ok.status).toBe(200);
    }
    expect(sendMail).toHaveBeenCalledTimes(5);

    const sixth = await processContactSubmission({
      rawBody: validBody,
      ip: '203.0.113.30',
      nowMs: t0 + 10_000,
      rateLimiter: limiter,
      sendMail,
    });
    expect(sixth.status).toBe(429);
    expect(sendMail).toHaveBeenCalledTimes(5);

    // After 60 minutes window passes, another request succeeds
    const afterWindow = await processContactSubmission({
      rawBody: validBody,
      ip: '203.0.113.30',
      nowMs: t0 + 60 * 60_000 + 1000,
      rateLimiter: limiter,
      sendMail,
    });
    expect(afterWindow.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(6);
  });
});
