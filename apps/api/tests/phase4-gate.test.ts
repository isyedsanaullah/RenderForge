import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, desc, eq, shops } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import { createProductRegistry } from '../src/products/index.js';
import { KapProductAdapter } from '../src/products/kap.js';
import {
  makeTestEnv,
  seedVerifiedSession,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PANEL_DIST_DIR = path.resolve(__dirname, '../../panel/dist');
const KAP_BACKEND_DIR = 'D:/projects/KAP-Software/backend';
const KAP_CLIENT_DIR = 'D:/projects/KAP-Software/client';
const KAP_COPY_URI = 'mongodb://127.0.0.1:27017/kap_copy';
const PANEL_SECRET = 'rf-phase4-gate-shared-secret-32b!';

const VALID_PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde,
]);

function buildMultipart(filename: string, mime: string, content: Buffer) {
  const boundary = '----RfPhase4Boundary123456';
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

interface SnapshotSummary {
  collections: Record<string, { docs: number; indexes: number }>;
}

async function snapshotMongoDb(uri: string): Promise<SnapshotSummary> {
  const mongooseMod = await import(
    pathToFileURL(`${KAP_BACKEND_DIR}/node_modules/mongoose/index.js`).href
  );
  const mongoose = mongooseMod.default;
  const conn = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5000 }).asPromise();
  try {
    const cols = await conn.db.listCollections().toArray();
    const collections: Record<string, { docs: number; indexes: number }> = {};
    for (const c of cols) {
      if (c.name.startsWith('system.')) continue;
      const col = conn.db.collection(c.name);
      const [docs, indexes] = await Promise.all([col.countDocuments(), col.indexes()]);
      collections[c.name] = { docs, indexes: indexes.length };
    }
    return { collections };
  } finally {
    await conn.close();
  }
}

describe('Phase 4 Exit Gate (kap_copy read-only + local KAP + Panel API/UI)', () => {
  const suffix = crypto.randomBytes(4).toString('hex');
  const registryUri = `mongodb://127.0.0.1:27017/kap_registry_p4e2e_${suffix}`;
  const shopbUri = `mongodb://127.0.0.1:27017/kap_shopb_p4e2e_${suffix}`;

  let kapServer: http.Server;
  let kapBaseUrl = '';
  let panelApp: AppInstance | null = null;
  let kapCopyBaseline: SnapshotSummary;
  let freshCookie = '';
  let staleCookie = '';

  let getRegistryDb: () => Promise<{
    conn: { dropDatabase: () => Promise<unknown> };
    Shop: { create: (doc: unknown) => Promise<unknown> };
  }>;
  let closeRegistryDb: () => Promise<void>;
  let getShopDb: (shop: { slug: string; uri: string }) => Promise<{
    conn: { dropDatabase: () => Promise<unknown> };
    models: Record<
      string,
      { findOne: () => { lean: () => Promise<Record<string, unknown> | null> } }
    >;
  }>;
  let closeAllShopDbs: () => Promise<void>;
  let resolveCloudinaryUploadConfig: (
    shop: { slug: string; isLive: boolean },
    folder: string
  ) => { cloud_name: string; api_key: string; api_secret: string; folder: string };
  let replayQueueSafely: (
    queue: {
      shiftRequest: () => Promise<{ request: Request } | undefined>;
      unshiftRequest: (entry: { request: Request }) => Promise<void>;
    },
    opts?: { fetchFn?: typeof fetch }
  ) => Promise<{ anyFailed: boolean; suspended: boolean; statusReason: string | null }>;

  const prevEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    await truncateTestTables();

    kapCopyBaseline = await snapshotMongoDb(KAP_COPY_URI);
    expect(Object.keys(kapCopyBaseline.collections).length).toBeGreaterThanOrEqual(8);

    for (const key of [
      'KAP_ENV',
      'MULTI_SHOP_ENABLED',
      'MONGO_URI',
      'KAP_REGISTRY_URI',
      'KAP_REGISTRY_KEY',
      'PANEL_SECRET',
      'JWT_SECRET',
      'LIVE_ORIGIN',
      'KAP_SHOP_ORIGIN_TEMPLATE',
      'KAP_REGISTRY_TIMEOUT_MS',
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
      'RF_CLOUDINARY_CLOUD_NAME',
      'RF_CLOUDINARY_API_KEY',
      'RF_CLOUDINARY_API_SECRET',
    ]) {
      prevEnv[key] = process.env[key];
    }

    process.env.KAP_ENV = 'dev';
    process.env.MULTI_SHOP_ENABLED = 'true';
    process.env.MONGO_URI = KAP_COPY_URI;
    process.env.KAP_REGISTRY_URI = registryUri;
    process.env.KAP_REGISTRY_KEY = crypto.randomBytes(32).toString('base64');
    process.env.PANEL_SECRET = PANEL_SECRET;
    process.env.JWT_SECRET = 'phase4-gate-kap-jwt-secret';
    process.env.LIVE_ORIGIN = 'http://kap.localhost:5173';
    process.env.KAP_SHOP_ORIGIN_TEMPLATE = 'http://{slug}.localhost:5173';
    process.env.CLOUDINARY_CLOUD_NAME = 'live-kap-cloud';
    process.env.CLOUDINARY_API_KEY = 'live-kap-key';
    process.env.CLOUDINARY_API_SECRET = 'live-kap-secret';
    process.env.RF_CLOUDINARY_CLOUD_NAME = 'rf-gate-cloud';
    process.env.RF_CLOUDINARY_API_KEY = 'rf-gate-key';
    process.env.RF_CLOUDINARY_API_SECRET = 'rf-gate-secret';

    const registryMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/tenancy/registry.js`).href);
    const connMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/tenancy/connections.js`).href);
    const cloudMod = await import(
      pathToFileURL(`${KAP_BACKEND_DIR}/utils/cloudinaryUpload.js`).href
    );
    const syncMod = await import(
      pathToFileURL(`${KAP_CLIENT_DIR}/src/utils/offlineSyncReplay.js`).href
    );
    const appMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/app.js`).href);

    getRegistryDb = registryMod.getRegistryDb;
    closeRegistryDb = registryMod.closeRegistryDb;
    getShopDb = connMod.getShopDb;
    closeAllShopDbs = connMod.closeAllShopDbs;
    resolveCloudinaryUploadConfig = cloudMod.resolveCloudinaryUploadConfig;
    replayQueueSafely = syncMod.replayQueueSafely;

    // Seed protected live `kap` entry into local registry only (never touching kap_copy!)
    const { Shop } = await getRegistryDb();
    await Shop.create({
      slug: 'kap',
      origins: ['http://kap.localhost:5173', 'https://kap.itrcpak.com'],
      uriEnv: 'MONGO_URI',
      companyName: 'Karachi Auto Parts',
      ownerEmail: 'admin@kap.com',
      dbLabel: 'live-env:MONGO_URI',
      status: 'active',
      planSlug: 'enterprise',
      limits: {},
      protected: true,
    });
    registryMod.clearRegistryCache();

    kapServer = http.createServer(appMod.default);
    await new Promise<void>((resolve) => kapServer.listen(0, '127.0.0.1', resolve));
    const addr = kapServer.address() as { port: number };
    kapBaseUrl = `http://127.0.0.1:${addr.port}`;

    const env = makeTestEnv({
      PRODUCT_KAP_URL: kapBaseUrl,
      PRODUCT_KAP_SECRET: PANEL_SECRET,
    });

    panelApp = await buildApp({
      env,
      panelDistDir: PANEL_DIST_DIR,
      slowdownBaseMs: 0,
      products: createProductRegistry(env, {
        kap: new KapProductAdapter({ baseUrl: kapBaseUrl, secret: PANEL_SECRET }),
      }),
      uploadLogo: async ({ mimeType }) =>
        `https://res.cloudinary.com/rf-gate-cloud/image/upload/renderforge/shop-logos/shop-b.${
          mimeType === 'image/png' ? 'png' : 'jpg'
        }`,
    });

    const fresh = await seedVerifiedSession(panelApp, { email: 'p4gate-fresh@renderforge.pk' });
    freshCookie = fresh.cookie;

    const stale = await seedVerifiedSession(panelApp, {
      email: 'p4gate-stale@renderforge.pk',
      totpAgeMs: 11 * 60_000,
    });
    staleCookie = stale.cookie;
  }, 30000);

  afterAll(async () => {
    try {
      await panelApp?.close();
    } catch {
      // Ignore if already closed during offline resilience test
    }
    await new Promise<void>((resolve) => kapServer?.close(() => resolve()) ?? resolve());

    // Drop ONLY disposable e2e databases — NEVER kap_copy!
    try {
      const db = await getShopDb({ slug: 'shop-b', uri: shopbUri });
      await db.conn.dropDatabase();
    } catch {
      // Ignore
    }
    try {
      if (process.env.KAP_REGISTRY_URI === registryUri) {
        const reg = await getRegistryDb();
        await reg.conn.dropDatabase();
      }
    } catch {
      // Ignore
    }
    await closeAllShopDbs?.();
    await closeRegistryDb?.();
    await truncateTestTables();

    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }, 30000);

  it('enforces onboarding, CNIC/logo security, isolation, suspension/403 retention, protected guards, and registry-down resilience with 0 kap_copy diff', async () => {
    expect(panelApp).not.toBeNull();
    const app = panelApp!;

    // 1. Panel UI static build served cleanly
    const uiRes = await app.inject({ method: 'GET', url: '/' });
    expect(uiRes.statusCode).toBe(200);
    expect(uiRes.headers['content-type']).toContain('text/html');

    // 2. Upload logo gates (>1MB, fake PNG magic bytes, valid PNG)
    const oversized = buildMultipart('big.png', 'image/png', Buffer.alloc(1024 * 1024 + 64, 0x41));
    const oversizedRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: { origin: TEST_PANEL_ORIGIN, 'content-type': oversized.contentType },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: oversized.payload,
    });
    expect(oversizedRes.statusCode).toBe(413);

    const fakePng = buildMultipart(
      'fake.png',
      'image/png',
      Buffer.from('not-really-a-png-text-file', 'utf8')
    );
    const fakeRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: { origin: TEST_PANEL_ORIGIN, 'content-type': fakePng.contentType },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: fakePng.payload,
    });
    expect(fakeRes.statusCode).toBe(400);
    expect(fakeRes.json().error.code).toBe('INVALID_IMAGE_TYPE');

    const realPng = buildMultipart('logo.png', 'image/png', VALID_PNG_BYTES);
    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/uploads/logo',
      headers: { origin: TEST_PANEL_ORIGIN, 'content-type': realPng.contentType },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: realPng.payload,
    });
    expect(uploadRes.statusCode).toBe(201);
    const { logoUrl } = uploadRes.json() as { logoUrl: string };
    expect(logoUrl).toContain('rf-gate-cloud');

    // 3. Create plan + provision shop-b through Panel API
    const planRes = await app.inject({
      method: 'POST',
      url: '/api/plans',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: {
        product: 'kap',
        name: 'Starter Monthly',
        slug: 'starter-monthly',
        pricePaisa: 500000,
        billingCycle: 'monthly',
        limits: { maxEmployees: 2, maxProducts: 50 },
      },
    });
    expect(planRes.statusCode).toBe(201);
    const planId = (planRes.json() as { plan: { id: string } }).plan.id;

    const createShopRes = await app.inject({
      method: 'POST',
      url: '/api/shops',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: {
        product: 'kap',
        slug: 'shop-b',
        companyName: 'Peshawar Hydraulic Parts',
        ownerName: 'Zainab Bibi',
        cnic: '4210112345679',
        ownerPhone: '0300-5556677',
        ownerEmail: 'zainab@phparts.pk',
        logoUrl,
        mongoUri: shopbUri,
        planId,
        status: 'active',
      },
    });
    expect(createShopRes.statusCode).toBe(201);
    const createdBody = createShopRes.json();
    const shopBId = createdBody.shop.id as string;
    expect(createdBody.loginUrl).toBe('http://shop-b.localhost:5173');
    expect(createdBody.temporaryPassword.length).toBeGreaterThanOrEqual(16);

    // 4. CNIC encryption, masking, normalization, and fresh-TOTP audit
    const [rawPgShop] = await app.db.select().from(shops).where(eq(shops.id, shopBId));
    expect(rawPgShop?.ownerCnicEnc?.startsWith('v1:')).toBe(true);
    expect(rawPgShop?.ownerPhone).toBe('923005556677');

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/shops?product=kap',
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(listRes.statusCode).toBe(200);
    const listedShopB = (
      listRes.json() as { shops: Array<Record<string, unknown>> }
    ).shops.find((s) => s.slug === 'shop-b');
    expect(listedShopB?.ownerCnicMasked).toBe('*****-*******-9');
    expect(listedShopB?.ownerCnicEnc).toBeUndefined();

    const staleReveal = await app.inject({
      method: 'GET',
      url: `/api/shops/${shopBId}/cnic`,
      cookies: { [TEST_COOKIE_NAME]: staleCookie },
    });
    expect(staleReveal.statusCode).toBe(403);
    expect(staleReveal.json().error.code).toBe('TOTP_REQUIRED');

    const freshReveal = await app.inject({
      method: 'GET',
      url: `/api/shops/${shopBId}/cnic`,
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(freshReveal.statusCode).toBe(200);
    expect(freshReveal.json().cnic).toBe('42101-1234567-9');

    const [cnicAudit] = await app.db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, AUDIT_ACTIONS.SHOP_CNIC_VIEWED))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    expect(cnicAudit?.shopId).toBe(shopBId);

    // Confirm KAP shop-b Company has zero CNIC
    const shopbConn = await getShopDb({ slug: 'shop-b', uri: shopbUri });
    const kapCompany = await shopbConn.models.Company.findOne().lean();
    expect(kapCompany?.shopName).toBe('Peshawar Hydraulic Parts');
    expect(kapCompany?.ownerName).toBe('Zainab Bibi');
    expect(kapCompany?.cnic).toBeUndefined();

    // 5. Attempting to provision against non-empty kap_copy must be refused cleanly
    const kapCopyAttempt = await app.inject({
      method: 'POST',
      url: '/api/shops',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: {
        product: 'kap',
        slug: 'shop-copycat',
        companyName: 'Blocked Attempt',
        ownerName: 'Tester',
        cnic: '42101-9999999-1',
        ownerPhone: '923001112233',
        ownerEmail: 'blocked@example.com',
        logoUrl,
        mongoUri: KAP_COPY_URI,
        planId,
        status: 'active',
      },
    });
    expect(kapCopyAttempt.statusCode).toBe(400);
    expect(kapCopyAttempt.json().error.code).toBe('LIVE_URI_FORBIDDEN');

    // 6. Log in to real KAP HTTP server at shop-b.localhost -> tid + isolation + mismatch
    const kapLoginRes = await fetch(`${kapBaseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://shop-b.localhost:5173',
      },
      body: JSON.stringify({
        email: 'zainab@phparts.pk',
        password: createdBody.temporaryPassword,
      }),
    });
    expect(kapLoginRes.status).toBe(200);
    const kapLoginJson = (await kapLoginRes.json()) as { accessToken: string };
    const shopbToken = kapLoginJson.accessToken;
    const jwtPayload = JSON.parse(
      Buffer.from(shopbToken.split('.')[1]!, 'base64url').toString('utf8')
    ) as { tid?: string };
    expect(jwtPayload.tid).toBe('shop-b');

    const shopbAddProd = await fetch(`${kapBaseUrl}/api/products`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://shop-b.localhost:5173',
        Authorization: `Bearer ${shopbToken}`,
      },
      body: JSON.stringify({
        name: 'Shop-B Piston Seal',
        category: 'Seals',
        buyPrice: 250,
        sellPrice: 400,
        stock: 15,
      }),
    });
    expect(shopbAddProd.status).toBe(201);

    // shop-b only sees its single product (zero kap_copy leakage)
    const shopbListProd = await fetch(`${kapBaseUrl}/api/products?getAll=true`, {
      headers: {
        Origin: 'http://shop-b.localhost:5173',
        Authorization: `Bearer ${shopbToken}`,
      },
    });
    const shopbProds = (await shopbListProd.json()) as { products: Array<{ name: string }> };
    expect(shopbProds.products.map((p) => p.name)).toEqual(['Shop-B Piston Seal']);

    // Cross-shop mismatch -> 403 SHOP_MISMATCH
    const mismatchRes = await fetch(`${kapBaseUrl}/api/products`, {
      headers: {
        Origin: 'http://kap.localhost:5173',
        Authorization: `Bearer ${shopbToken}`,
      },
    });
    expect(mismatchRes.status).toBe(403);
    expect(((await mismatchRes.json()) as { code: string }).code).toBe('SHOP_MISMATCH');

    // 7. Suspend shop-b -> 403 SHOP_SUSPENDED + Workbox replayQueueSafely preserves offline sale
    const suspendRes = await app.inject({
      method: 'PATCH',
      url: `/api/shops/${shopBId}/status`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: { status: 'suspended', statusReason: 'Payment overdue in E2E gate' },
    });
    expect(suspendRes.statusCode).toBe(200);

    const shopbBlocked = await fetch(`${kapBaseUrl}/api/products`, {
      headers: {
        Origin: 'http://shop-b.localhost:5173',
        Authorization: `Bearer ${shopbToken}`,
      },
    });
    expect(shopbBlocked.status).toBe(403);
    expect(((await shopbBlocked.json()) as { code: string }).code).toBe('SHOP_SUSPENDED');

    // Replay a queued offline POST /api/sales against the real suspended KAP endpoint
    const queuedEntries = [
      {
        request: new Request(`${kapBaseUrl}/api/sales`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Origin: 'http://shop-b.localhost:5173',
            Authorization: `Bearer ${shopbToken}`,
          },
          body: JSON.stringify({ items: [] }),
        }),
      },
    ];
    const replayRes = await replayQueueSafely({
      async shiftRequest() {
        return queuedEntries.shift();
      },
      async unshiftRequest(entry) {
        queuedEntries.unshift(entry);
      },
    });
    expect(replayRes.suspended).toBe(true);
    expect(replayRes.anyFailed).toBe(true);
    expect(queuedEntries).toHaveLength(1);

    // 8. Sync live protected `kap` into Panel & confirm 403 PROTECTED_SHOP on password reset
    const syncRes = await app.inject({
      method: 'POST',
      url: '/api/shops/sync',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(syncRes.statusCode).toBe(200);

    const afterSync = (
      await app.inject({
        method: 'GET',
        url: '/api/shops?product=kap',
        cookies: { [TEST_COOKIE_NAME]: freshCookie },
      })
    ).json() as { shops: Array<{ id: string; slug: string; isProtected: boolean }> };
    const syncedKap = afterSync.shops.find((s) => s.slug === 'kap');
    expect(syncedKap?.isProtected).toBe(true);

    const resetKapRes = await app.inject({
      method: 'POST',
      url: `/api/shops/${syncedKap!.id}/reset-owner-password`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
    });
    expect(resetKapRes.statusCode).toBe(403);
    expect(resetKapRes.json().error.code).toBe('PROTECTED_SHOP');

    // 9. PKR billing payment & invoice sequence
    const payRes = await app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: freshCookie },
      payload: {
        shopId: shopBId,
        amountPaisa: 500000,
        periodFrom: '2026-12-01',
        periodTo: '2026-12-31',
        method: 'jazzcash',
        reference: 'JC-GATE-001',
      },
    });
    expect(payRes.statusCode).toBe(201);
    expect((payRes.json() as { payment: { invoiceNo: string } }).payment.invoiceNo).toMatch(
      /^RF-\d{4}-00001$/
    );

    // 10. RF_CLOUDINARY_* folder isolation check
    const shopbCloud = resolveCloudinaryUploadConfig({ slug: 'shop-b', isLive: false }, 'company');
    expect(shopbCloud.cloud_name).toBe('rf-gate-cloud');
    expect(shopbCloud.folder).toBe('kap-shops/shop-b/');
    const kapCloud = resolveCloudinaryUploadConfig({ slug: 'kap', isLive: true }, 'company');
    expect(kapCloud.cloud_name).toBe('live-kap-cloud');
    expect(kapCloud.folder).toBe('company');

    // 11. Stop Panel API & disconnect kap_registry -> live kap (kap_copy) keeps working 200
    await app.close();
    panelApp = null;
    await closeRegistryDb();
    process.env.KAP_REGISTRY_TIMEOUT_MS = '300';
    process.env.KAP_REGISTRY_URI = 'mongodb://127.0.0.1:1/panel_and_registry_stopped';

    const kapPublicRes = await fetch(`${kapBaseUrl}/api/profile/company/public`, {
      headers: { Origin: 'http://kap.localhost:5173' },
    });
    expect(kapPublicRes.status).toBe(200);
    const kapPublicJson = (await kapPublicRes.json()) as {
      companyName: string;
      statistics: { products: number };
    };
    expect(kapPublicJson.companyName).toBe('Karachi Auto Parts');
    expect(kapPublicJson.statistics.products).toBeGreaterThan(0);

    // 12. Verify kap_copy has 0 document or index diff
    process.env.KAP_REGISTRY_URI = registryUri;
    const kapCopyAfter = await snapshotMongoDb(KAP_COPY_URI);
    expect(kapCopyAfter).toEqual(kapCopyBaseline);
  }, 30000);
});
