import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { auditLogs, desc, eq, plans, shops } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import { FakeProductAdapter } from '../src/products/fake.js';
import { createProductRegistry } from '../src/products/index.js';
import {
  makeTestEnv,
  seedVerifiedSession,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

function buildMultipart(filename: string, mime: string, content: Buffer) {
  const boundary = '----RfTestBoundary987654';
  const head = Buffer.from(
    `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
    'utf8'
  );
  const tail = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
  return {
    payload: Buffer.concat([head, content, tail]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

describe('Logo upload, Shops onboarding, CNIC privacy & protected safeguards', () => {
  const env = makeTestEnv();
  const fakeKap = new FakeProductAdapter('kap', [
    {
      externalId: 'kap',
      slug: 'kap',
      name: 'Karachi Auto Parts',
      ownerEmail: 'admin@kap.com',
      status: 'active',
      planSlug: 'starter-monthly',
      isProtected: true,
    },
  ]);

  let app: AppInstance;
  let freshCookie = '';
  let staleCookie = '';
  let planId = '';

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({
      env,
      slowdownBaseMs: 0,
      products: createProductRegistry(env, { kap: fakeKap }),
      uploadLogo: async ({ mimeType }) =>
        `https://res.cloudinary.com/demo/image/upload/renderforge/shop-logos/test.${
          mimeType === 'image/png' ? 'png' : 'jpg'
        }`,
    });

    const fresh = await seedVerifiedSession(app, { email: 'fresh@renderforge.pk' });
    freshCookie = fresh.cookie;

    const stale = await seedVerifiedSession(app, {
      email: 'stale@renderforge.pk',
      totpAgeMs: 6 * 60_000,
    });
    staleCookie = stale.cookie;

    const [plan] = await app.db
      .insert(plans)
      .values({
        product: 'kap',
        slug: 'starter-monthly',
        name: 'Starter Monthly',
        pricePaisa: 500000,
        billingCycle: 'monthly',
        limits: { maxEmployees: 5, maxProducts: 500 },
        isActive: true,
      })
      .returning();
    planId = plan!.id;
  });

  afterAll(async () => {
    await truncateTestTables();
    await app.close();
  });

  it('validates logo magic bytes & 1 MB limit on POST /api/uploads/logo', async () => {
    // 1. Valid PNG header
    const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    const validReq = buildMultipart('logo.png', 'image/png', pngBuf);
    const okRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: {
        origin: TEST_PANEL_ORIGIN,
        'content-type': validReq.contentType,
      },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: validReq.payload,
    });
    expect(okRes.statusCode).toBe(201);
    expect(okRes.json().logoUrl).toContain('renderforge/shop-logos');

    // 2. Spoofed .txt renamed to .png -> 400
    const spoofReq = buildMultipart('fake.png', 'image/png', Buffer.from('not really a png', 'utf8'));
    const spoofRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: {
        origin: TEST_PANEL_ORIGIN,
        'content-type': spoofReq.contentType,
      },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: spoofReq.payload,
    });
    expect(spoofRes.statusCode).toBe(400);
    expect(spoofRes.json().error.code).toBe('INVALID_IMAGE_TYPE');

    // 3. > 1 MB PNG -> 413
    const bigBuf = Buffer.concat([pngBuf, Buffer.alloc(1024 * 1024 + 50, 0)]);
    const bigReq = buildMultipart('huge.png', 'image/png', bigBuf);
    const bigRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: {
        origin: TEST_PANEL_ORIGIN,
        'content-type': bigReq.contentType,
      },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: bigReq.payload,
    });
    expect(bigRes.statusCode).toBe(413);
    expect(bigRes.json().error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('onboards shop with encrypted CNIC, normalized phone, no CNIC sent to product, fresh TOTP reveal audit, and protected guards', async () => {
    const createSpy = vi.spyOn(fakeKap, 'createShop');

    const createRes = await app.inject({
      method: 'POST',
      url: '/api/shops',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: {
        product: 'kap',
        slug: 'al-noor',
        companyName: 'Al-Noor Auto Parts',
        ownerName: 'Usman Tariq',
        cnic: '3520112345671',
        ownerPhone: '0300-1234567',
        ownerEmail: 'owner@alnoor.pk',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/renderforge/shop-logos/alnoor.png',
        planId,
        status: 'active',
        mongoUri: 'mongodb://127.0.0.1:27017/kap_alnoor',
      },
    });
    expect(createRes.statusCode).toBe(201);
    const createdShop = createRes.json().shop;
    expect(createdShop.ownerPhone).toBe('923001234567');
    expect(createdShop.ownerCnicMasked).toBe('*****-*******-1');
    expect(createdShop.ownerCnicEnc).toBeUndefined();
    expect(createRes.json().temporaryPassword).toBeTruthy();

    // Verify CNIC was NOT sent to product adapter
    const adapterCallArg = createSpy.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(adapterCallArg.cnic).toBeUndefined();
    expect(adapterCallArg.ownerCnicEnc).toBeUndefined();

    // Verify encrypted v1: CNIC in PostgreSQL
    const [dbShop] = await app.db
      .select()
      .from(shops)
      .where(eq(shops.id, createdShop.id))
      .limit(1);
    expect(dbShop!.ownerCnicEnc?.startsWith('v1:')).toBe(true);
    expect(dbShop!.ownerCnicLast4).toBe('5671');

    // List & Detail mask CNIC
    const listRes = await app.inject({
      method: 'GET',
      url: '/api/shops',
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().shops[0].ownerCnicMasked).toBe('*****-*******-1');
    expect(listRes.json().shops[0].ownerCnicEnc).toBeUndefined();

    // CNIC reveal requires fresh TOTP (< 5 min)
    const staleReveal = await app.inject({
      method: 'GET',
      url: `/api/shops/${createdShop.id}/cnic`,
      cookies: { [TEST_COOKIE_NAME]: staleCookie },
    });
    expect(staleReveal.statusCode).toBe(403);
    expect(staleReveal.json().error.code).toBe('TOTP_REQUIRED');

    const freshReveal = await app.inject({
      method: 'GET',
      url: `/api/shops/${createdShop.id}/cnic`,
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(freshReveal.statusCode).toBe(200);
    expect(freshReveal.json()).toEqual({ cnic: '35201-1234567-1' });

    const [latestAudit] = await app.db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(1);
    expect(latestAudit?.action).toBe(AUDIT_ACTIONS.SHOP_CNIC_VIEWED);

    // Sync brings in protected 'kap' without overwriting Al-Noor's onboarding fields
    const syncRes = await app.inject({
      method: 'POST',
      url: '/api/shops/sync',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.json().synced).toBe(2);

    const [alNoorAfterSync] = await app.db
      .select()
      .from(shops)
      .where(eq(shops.id, createdShop.id))
      .limit(1);
    expect(alNoorAfterSync?.ownerName).toBe('Usman Tariq');
    expect(alNoorAfterSync?.ownerPhone).toBe('923001234567');
    expect(alNoorAfterSync?.ownerCnicEnc).toBe(dbShop!.ownerCnicEnc);

    // Protected shop guards
    const [kapRow] = await app.db.select().from(shops).where(eq(shops.slug, 'kap')).limit(1);
    expect(kapRow?.isProtected).toBe(true);

    const resetProtected = await app.inject({
      method: 'POST',
      url: `/api/shops/${kapRow!.id}/reset-owner-password`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(resetProtected.statusCode).toBe(403);
    expect(resetProtected.json().error.code).toBe('PROTECTED_SHOP');

    const statusNoConfirm = await app.inject({
      method: 'PATCH',
      url: `/api/shops/${kapRow!.id}/status`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: { status: 'suspended', statusReason: 'Test' },
    });
    expect(statusNoConfirm.statusCode).toBe(400);
    expect(statusNoConfirm.json().error.code).toBe('CONFIRM_NAME_REQUIRED');
  });
});
