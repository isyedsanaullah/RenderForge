import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, desc, plans, shops } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { addDaysToDate, getPktToday } from '../src/lib/pkt-date.js';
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

describe('Billing transactions, invoice_seq & Dashboard API', () => {
  const env = makeTestEnv();
  const fakeKap = new FakeProductAdapter('kap', [
    {
      externalId: 'shop-one',
      slug: 'shop-one',
      name: 'Shop One Parts',
      ownerEmail: 'one@shop.pk',
      status: 'active',
      planSlug: 'starter',
      isProtected: false,
    },
  ]);

  let app: AppInstance;
  let cookie = '';
  let shopId = '';

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({
      env,
      slowdownBaseMs: 0,
      products: createProductRegistry(env, { kap: fakeKap }),
    });
    const session = await seedVerifiedSession(app);
    cookie = session.cookie;

    const [plan] = await app.db
      .insert(plans)
      .values({
        product: 'kap',
        slug: 'starter',
        name: 'Starter',
        pricePaisa: 500000,
        billingCycle: 'monthly',
        limits: { maxEmployees: 5 },
      })
      .returning();

    const [shop] = await app.db
      .insert(shops)
      .values({
        product: 'kap',
        externalId: 'shop-one',
        slug: 'shop-one',
        name: 'Shop One Parts',
        ownerPhone: '923001112233',
        ownerEmail: 'one@shop.pk',
        status: 'trial',
        trialEndsAt: '2026-12-10',
        paidUntil: '2026-12-10',
        planId: plan!.id,
      })
      .returning();
    shopId = shop!.id;
  });

  afterAll(async () => {
    await truncateTestTables();
    await app.close();
  });

  it('generates sequential RF-YYYY-NNNNN invoices, blocks duplicate refs until voided, rolls back paid_until, and builds dashboard KPIs', async () => {
    // 1. Record payment #1
    const pay1 = await app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        shopId,
        amountPaisa: 500000,
        method: 'jazzcash',
        reference: 'TID-998877',
        periodFrom: '2026-12-11',
        periodTo: '2027-01-10',
        notes: 'First month billing',
      },
    });
    expect(pay1.statusCode).toBe(201);
    const payment1 = pay1.json().payment;
    expect(payment1.invoiceNo).toMatch(/^RF-\d{4}-00001$/);
    expect(pay1.json().paidUntil).toBe('2027-01-10');

    // Duplicate non-voided (method, reference) rejected with 409
    const dupPay = await app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        shopId,
        amountPaisa: 500000,
        method: 'jazzcash',
        reference: 'TID-998877',
        periodFrom: '2027-01-11',
        periodTo: '2027-02-10',
      },
    });
    expect(dupPay.statusCode).toBe(409);
    expect(dupPay.json().error.code).toBe('DUPLICATE_PAYMENT_REFERENCE');

    // Record payment #2 with unique reference (expiring in 5 days for dashboard check)
    const pay2 = await app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        shopId,
        amountPaisa: 500000,
        method: 'bank',
        reference: 'IBFT-1122',
        periodFrom: getPktToday(),
        periodTo: addDaysToDate(getPktToday(), 5),
      },
    });
    expect(pay2.statusCode).toBe(201);
    const inv1Num = Number(payment1.invoiceNo.split('-')[2]);
    const inv2Num = Number(pay2.json().payment.invoiceNo.split('-')[2]);
    expect(pay2.json().payment.invoiceNo).toMatch(/^RF-\d{4}-\d{5}$/);
    expect(inv2Num).toBeGreaterThan(inv1Num);

    // Void payment #1 -> allows reusing TID-998877 later, and keeps paid_until from pay2
    const void1 = await app.inject({
      method: 'POST',
      url: `/api/payments/${payment1.id}/void`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: { voidReason: 'Entered wrong transaction ID' },
    });
    expect(void1.statusCode).toBe(200);
    expect(void1.json().payment.voidReason).toBe('Entered wrong transaction ID');

    // Void payment #2 -> paidUntil rolls back to shop.trialEndsAt ('2026-12-10')
    const pay2Id = pay2.json().payment.id as string;
    const void2 = await app.inject({
      method: 'POST',
      url: `/api/payments/${pay2Id}/void`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: { voidReason: 'Duplicate bank transfer' },
    });
    expect(void2.statusCode).toBe(200);
    expect(void2.json().paidUntil).toBe('2026-12-10');

    // Reusing TID-998877 now succeeds because pay1 was voided!
    const reuseRes = await app.inject({
      method: 'POST',
      url: '/api/payments',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        shopId,
        amountPaisa: 750000,
        method: 'jazzcash',
        reference: 'TID-998877',
        periodFrom: '2026-12-11',
        periodTo: addDaysToDate(getPktToday(), 3),
      },
    });
    expect(reuseRes.statusCode).toBe(201);
    const inv3Num = Number(reuseRes.json().payment.invoiceNo.split('-')[2]);
    expect(reuseRes.json().payment.invoiceNo).toMatch(/^RF-\d{4}-\d{5}$/);
    expect(inv3Num).toBeGreaterThan(inv2Num);

    // Single payment receipt lookup
    const detail = await app.inject({
      method: 'GET',
      url: `/api/payments/${reuseRes.json().payment.id}`,
      cookies: { [TEST_COOKIE_NAME]: cookie },
    });
    expect(detail.statusCode).toBe(200);
    expect(detail.json().payment.shop.ownerPhone).toBe('923001112233');

    // Dashboard summary reports 750000 paisa, expiringSoon (1 shop), PrintQ not_connected
    const dashRes = await app.inject({
      method: 'GET',
      url: '/api/dashboard',
      cookies: { [TEST_COOKIE_NAME]: cookie },
    });
    expect(dashRes.statusCode).toBe(200);
    const dash = dashRes.json();
    expect(dash.collectedThisMonthPaisa).toBe(750000);
    expect(dash.expiringSoon).toHaveLength(1);
    expect(dash.products).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ product: 'kap', configured: true, status: 'healthy' }),
        expect.objectContaining({ product: 'printq', configured: false, status: 'not_connected' }),
      ])
    );

    const agentsRes = await app.inject({
      method: 'GET',
      url: '/api/printq/agents',
      cookies: { [TEST_COOKIE_NAME]: cookie },
    });
    expect(agentsRes.statusCode).toBe(200);
    expect(agentsRes.json()).toEqual({ configured: false, agents: [] });

    const [lastAudit] = await app.db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(1);
    expect(lastAudit?.action).toBe(AUDIT_ACTIONS.PAYMENT_RECORDED);
  });
});
