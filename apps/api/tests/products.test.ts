import { describe, expect, it } from 'vitest';
import { verifySignedRequest } from '../src/lib/sign.js';
import { FakeProductAdapter } from '../src/products/fake.js';
import { ProductHttpClient } from '../src/products/http.js';
import { createProductRegistry } from '../src/products/index.js';
import { ProductError, type ActorCtx } from '../src/products/types.js';

const CTX: ActorCtx = {
  requestId: '0193f1a0-0001-7000-8000-000000000099',
  actor: 'admin',
};

describe('ProductHttpClient, adapters & optional registry', () => {
  it('signs every outgoing request with all 4 X-RF-* headers', async () => {
    const secret = 'shared-kap-secret-for-tests-1234';
    let capturedUrl = '';
    let capturedMethod = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';

    const mockFetch: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedMethod = init?.method ?? 'GET';
      capturedHeaders = (init?.headers as Record<string, string>) ?? {};
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    };

    const client = new ProductHttpClient({
      product: 'kap',
      baseUrl: 'https://kapi.example.com/',
      secret,
      fetchImpl: mockFetch,
    });

    const result = await client.request<{ ok: boolean }>({
      method: 'PUT',
      pathWithQuery: '/internal/panel/shops/demo/state?dry=1',
      body: { status: 'suspended' },
      ctx: CTX,
    });

    expect(result).toEqual({ ok: true });
    expect(capturedUrl).toBe('https://kapi.example.com/internal/panel/shops/demo/state?dry=1');

    const verification = verifySignedRequest({
      headers: capturedHeaders,
      method: capturedMethod,
      pathWithQuery: '/internal/panel/shops/demo/state?dry=1',
      rawBody: capturedBody,
      secret,
    });
    expect(verification).toMatchObject({
      ok: true,
      requestId: CTX.requestId,
      actor: CTX.actor,
    });
  });

  it('converts non-2xx responses and timeouts into typed ProductError', async () => {
    const client403 = new ProductHttpClient({
      product: 'kap',
      baseUrl: 'https://kapi.example.com',
      secret: 'secret',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({ error: { code: 'PROTECTED_SHOP', message: 'Cannot reset live shop' } }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        ),
    });

    await expect(
      client403.request({ method: 'POST', pathWithQuery: '/internal/panel/shops/kap/reset', ctx: CTX })
    ).rejects.toMatchObject({
      name: 'ProductError',
      product: 'kap',
      statusCode: 403,
      code: 'PROTECTED_SHOP',
      retryable: false,
    });

    const clientTimeout = new ProductHttpClient({
      product: 'kap',
      baseUrl: 'https://kapi.example.com',
      secret: 'secret',
      timeoutMs: 50,
      fetchImpl: async () => {
        const err = new Error('Timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });

    await expect(
      clientTimeout.request({ method: 'GET', pathWithQuery: '/internal/panel/health', ctx: CTX })
    ).rejects.toMatchObject({
      name: 'ProductError',
      product: 'kap',
      code: 'PRODUCT_TIMEOUT',
      retryable: true,
    });
  });

  it('omits printq cleanly when PRODUCT_PRINTQ_URL is unset', () => {
    const registry = createProductRegistry({
      PRODUCT_KAP_URL: 'https://kapi.example.com',
      PRODUCT_KAP_SECRET: 'kap-secret',
      PRODUCT_PRINTQ_URL: undefined,
      PRODUCT_PRINTQ_SECRET: undefined,
    });

    expect(registry.getConfiguredProducts()).toEqual(['kap']);
    expect(registry.isProductConfigured('kap')).toBe(true);
    expect(registry.isProductConfigured('printq')).toBe(false);
    expect(() => registry.getAdapter('printq')).toThrow();
  });

  it('FakeProductAdapter supports lifecycle and blocks protected password reset', async () => {
    const fake = new FakeProductAdapter('kap', [
      {
        externalId: 'kap',
        slug: 'kap',
        name: 'Karachi Auto Parts',
        ownerEmail: 'admin@kap.com',
        status: 'active',
        planSlug: 'legacy',
        isProtected: true,
      },
    ]);

    await expect(fake.resetOwnerPassword('kap', CTX)).rejects.toBeInstanceOf(ProductError);
    await expect(fake.resetOwnerPassword('kap', CTX)).rejects.toMatchObject({
      code: 'PROTECTED_SHOP',
      statusCode: 403,
    });

    const created = await fake.createShop(
      {
        slug: 'al-noor',
        companyName: 'Al-Noor Auto',
        ownerName: 'Usman',
        ownerEmail: 'owner@alnoor.pk',
        ownerPhone: '923001234567',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/logo.png',
        planSlug: 'starter-monthly',
        limits: { users: 5 },
        status: 'active',
        paidUntil: null,
      },
      CTX
    );
    expect(created.externalId).toBe('al-noor');

    await fake.pushState(
      'al-noor',
      {
        status: 'suspended',
        statusReason: 'Overdue invoice',
        planSlug: 'starter-monthly',
        limits: { users: 5 },
        paidUntil: null,
      },
      CTX
    );

    const list = await fake.listShops(CTX);
    expect(list.find((s) => s.externalId === 'al-noor')?.status).toBe('suspended');
  });
});
