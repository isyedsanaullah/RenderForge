import crypto from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { KapProductAdapter } from '../src/products/kap.js';
import { ProductError } from '../src/products/types.js';

const KAP_BACKEND_DIR = 'D:/projects/KAP-Software/backend';
const SECRET = 'rf-kap-adapter-integration-secret-32b';

describe('KapProductAdapter live HTTP integration with local KAP Express server (P4-T16)', () => {
  let server: http.Server;
  let adapter: KapProductAdapter;
  let liveUri: string;
  let shopbUri: string;
  let nonEmptyUri: string;
  let registryUri: string;
  let closeAllShopDbs: () => Promise<void>;
  let closeRegistryDb: () => Promise<void>;
  let getShopDb: (shop: { slug: string; uri: string }) => Promise<{
    conn: { dropDatabase: () => Promise<unknown> };
    models: Record<string, { create: (doc: unknown) => Promise<unknown>; findOne: () => { lean: () => Promise<Record<string, unknown> | null> } }>;
  }>;
  let getRegistryDb: () => Promise<{
    conn: { dropDatabase: () => Promise<unknown> };
    Shop: { create: (doc: unknown) => Promise<unknown> };
  }>;
  const prevEnv: Record<string, string | undefined> = {};

  beforeAll(async () => {
    const suffix = crypto.randomBytes(4).toString('hex');
    registryUri = `mongodb://127.0.0.1:27017/kap_registry_rf_int_${suffix}`;
    liveUri = `mongodb://127.0.0.1:27017/kap_live_rf_int_${suffix}`;
    shopbUri = `mongodb://127.0.0.1:27017/kap_shopb_rf_int_${suffix}`;
    nonEmptyUri = `mongodb://127.0.0.1:27017/kap_nonempty_rf_int_${suffix}`;

    for (const key of [
      'KAP_ENV',
      'MULTI_SHOP_ENABLED',
      'MONGO_URI',
      'KAP_REGISTRY_URI',
      'KAP_REGISTRY_KEY',
      'PANEL_SECRET',
      'JWT_SECRET',
      'KAP_SHOP_ORIGIN_TEMPLATE',
    ]) {
      prevEnv[key] = process.env[key];
    }

    process.env.KAP_ENV = 'test';
    process.env.MULTI_SHOP_ENABLED = 'true';
    process.env.MONGO_URI = liveUri;
    process.env.KAP_REGISTRY_URI = registryUri;
    process.env.KAP_REGISTRY_KEY = crypto.randomBytes(32).toString('base64');
    process.env.PANEL_SECRET = SECRET;
    process.env.JWT_SECRET = 'kap-adapter-jwt-secret';
    process.env.KAP_SHOP_ORIGIN_TEMPLATE = 'http://{slug}.localhost:5173';

    const registryMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/tenancy/registry.js`).href);
    const connMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/tenancy/connections.js`).href);
    const appMod = await import(pathToFileURL(`${KAP_BACKEND_DIR}/app.js`).href);

    getRegistryDb = registryMod.getRegistryDb;
    closeRegistryDb = registryMod.closeRegistryDb;
    getShopDb = connMod.getShopDb;
    closeAllShopDbs = connMod.closeAllShopDbs;

    const { Shop } = await getRegistryDb();
    await Shop.create({
      slug: 'kap',
      origins: ['http://kap.localhost:5173'],
      uriEnv: 'MONGO_URI',
      companyName: 'Karachi Auto Parts',
      ownerEmail: 'admin@kap.com',
      status: 'active',
      limits: {},
      protected: true,
    });

    const liveDb = await getShopDb({ slug: 'kap', uri: liveUri });
    await liveDb.models.Company.create({ shopName: 'Karachi Auto Parts' });

    const preDb = await getShopDb({ slug: 'nonempty-seed', uri: nonEmptyUri });
    await preDb.models.Customer.create({ name: 'Existing Client' });
    await closeAllShopDbs();

    server = http.createServer(appMod.default);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as { port: number };

    adapter = new KapProductAdapter({
      baseUrl: `http://127.0.0.1:${addr.port}`,
      secret: SECRET,
    });
  }, 30000);

  afterAll(async () => {
    await new Promise<void>((resolve) => server?.close(() => resolve()) ?? resolve());
    for (const [slug, uri] of [
      ['kap', liveUri],
      ['shopb', shopbUri],
      ['nonempty-seed', nonEmptyUri],
    ]) {
      try {
        const db = await getShopDb({ slug, uri });
        await db.conn.dropDatabase();
      } catch {
        // Ignore cleanup errors
      }
    }
    try {
      const reg = await getRegistryDb();
      await reg.conn.dropDatabase();
    } catch {
      // Ignore
    }
    await closeAllShopDbs?.();
    await closeRegistryDb?.();
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }, 30000);

  it('round-trips health, listShops, createShop, getShop, pushState, and resetOwnerPassword with zero CNIC transmission', async () => {
    const h = await adapter.health({ actor: 'admin', requestId: crypto.randomUUID() });
    expect(h.ok).toBe(true);

    const initialList = await adapter.listShops({ actor: 'admin', requestId: crypto.randomUUID() });
    expect(initialList).toHaveLength(1);
    expect(initialList[0]?.slug).toBe('kap');
    expect(initialList[0]?.isProtected).toBe(true);

    // Passing a noisy object with extra cnic key via type cast must STILL strip cnic
    const created = await adapter.createShop(
      {
        panelShopId: 'panel-id-shopb',
        slug: 'shopb',
        companyName: 'Multan Tractors & Co',
        ownerName: 'Tariq Mehmood',
        ownerEmail: 'tariq@multantractors.pk',
        ownerPhone: '923007778899',
        logoUrl: 'https://res.cloudinary.com/demo/image/upload/logo.png',
        mongoUri: shopbUri,
        planSlug: 'starter',
        limits: { maxEmployees: 3, maxProducts: 150 },
        status: 'active',
        paidUntil: null,
        ...({ cnic: '42101-1234567-1' } as Record<string, unknown>),
      },
      { actor: 'admin', requestId: crypto.randomUUID() }
    );

    expect(created.externalId).toBe('shopb');
    expect(created.loginUrl).toBe('http://shopb.localhost:5173');
    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(16);

    // Verify Company in KAP has zero CNIC
    const shopbDb = await getShopDb({ slug: 'shopb', uri: shopbUri });
    const company = await shopbDb.models.Company.findOne().lean();
    expect(company?.shopName).toBe('Multan Tractors & Co');
    expect(company?.cnic).toBeUndefined();

    const stats = await adapter.getShop('shopb', {
      actor: 'admin',
      requestId: crypto.randomUUID(),
    });
    expect(stats.usersCount).toBe(1);
    expect(stats.catalogOrOrdersCount).toBe(0);

    await expect(
      adapter.pushState(
        'shopb',
        {
          status: 'suspended',
          statusReason: 'Overdue invoice',
          planSlug: 'starter',
          limits: { maxEmployees: 3, maxProducts: 150 },
          paidUntil: null,
        },
        { actor: 'system', requestId: crypto.randomUUID() }
      )
    ).resolves.toBeUndefined();

    const reset = await adapter.resetOwnerPassword('shopb', {
      actor: 'admin',
      requestId: crypto.randomUUID(),
    });
    expect(reset.temporaryPassword.length).toBeGreaterThanOrEqual(16);
    expect(reset.temporaryPassword).not.toBe(created.temporaryPassword);
  });

  it('maps LIVE_URI_FORBIDDEN, NON_EMPTY_DATABASE, and PROTECTED_SHOP to clean ProductErrors', async () => {
    await expect(
      adapter.createShop(
        {
          panelShopId: 'live-attempt',
          slug: 'livecopy',
          companyName: 'Live Copy',
          ownerName: 'A',
          ownerEmail: 'a@b.com',
          ownerPhone: '923001112233',
          logoUrl: 'https://res.cloudinary.com/demo/image/upload/a.png',
          mongoUri: liveUri,
          planSlug: 'starter',
          limits: {},
          status: 'active',
          paidUntil: null,
        },
        { actor: 'admin', requestId: crypto.randomUUID() }
      )
    ).rejects.toMatchObject({
      name: 'ProductError',
      code: 'LIVE_URI_FORBIDDEN',
      statusCode: 400,
    });

    await expect(
      adapter.createShop(
        {
          panelShopId: 'nonempty-attempt',
          slug: 'nonemptyshop',
          companyName: 'Non Empty',
          ownerName: 'B',
          ownerEmail: 'b@c.com',
          ownerPhone: '923001112244',
          logoUrl: 'https://res.cloudinary.com/demo/image/upload/b.png',
          mongoUri: nonEmptyUri,
          planSlug: 'starter',
          limits: {},
          status: 'active',
          paidUntil: null,
        },
        { actor: 'admin', requestId: crypto.randomUUID() }
      )
    ).rejects.toMatchObject({
      name: 'ProductError',
      code: 'NON_EMPTY_DATABASE',
      statusCode: 409,
    });

    try {
      await adapter.resetOwnerPassword('kap', {
        actor: 'admin',
        requestId: crypto.randomUUID(),
      });
      expect.unreachable('Expected PROTECTED_SHOP rejection');
    } catch (err) {
      expect(err).toBeInstanceOf(ProductError);
      expect((err as ProductError).code).toBe('PROTECTED_SHOP');
      expect((err as ProductError).statusCode).toBe(403);
    }
  });
});
