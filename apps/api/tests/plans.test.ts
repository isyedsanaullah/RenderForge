import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, desc } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import {
  makeTestEnv,
  seedVerifiedSession,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

describe('Panel Plans API (/api/plans)', () => {
  const env = makeTestEnv();
  let app: AppInstance;
  let cookie = '';

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({ env, slowdownBaseMs: 0 });
    const session = await seedVerifiedSession(app);
    cookie = session.cookie;
  });

  afterAll(async () => {
    await truncateTestTables();
    await app.close();
  });

  it('creates, lists, validates per-product limits, rejects duplicates (409), deactivates, and logs audit rows', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/plans',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        product: 'kap',
        slug: 'starter-monthly',
        name: 'Starter Monthly',
        pricePaisa: 500000,
        billingCycle: 'monthly',
        limits: { maxEmployees: 5, maxProducts: 500 },
      },
    });
    expect(createRes.statusCode).toBe(201);
    const planId = createRes.json().plan.id as string;
    expect(createRes.json().plan.pricePaisa).toBe(500000);

    // Invalid limit key for kap (maxPrinters belongs to printq)
    const badLimit = await app.inject({
      method: 'POST',
      url: '/api/plans',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        product: 'kap',
        slug: 'bad-limit',
        name: 'Bad Limit',
        pricePaisa: 100000,
        billingCycle: 'monthly',
        limits: { maxPrinters: 2 },
      },
    });
    expect(badLimit.statusCode).toBe(400);

    // Duplicate (product, slug) -> 409
    const dupRes = await app.inject({
      method: 'POST',
      url: '/api/plans',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: {
        product: 'kap',
        slug: 'starter-monthly',
        name: 'Dup Starter',
        pricePaisa: 500000,
        billingCycle: 'monthly',
        limits: {},
      },
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().error.code).toBe('PLAN_SLUG_EXISTS');

    // Update / deactivate
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/plans/${planId}`,
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: cookie },
      payload: { isActive: false, limits: { maxEmployees: 8 } },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().plan.isActive).toBe(false);

    // activeOnly filter excludes deactivated plan
    const activeList = await app.inject({
      method: 'GET',
      url: '/api/plans?product=kap&activeOnly=true',
      cookies: { [TEST_COOKIE_NAME]: cookie },
    });
    expect(activeList.statusCode).toBe(200);
    expect(activeList.json().plans).toHaveLength(0);

    const allList = await app.inject({
      method: 'GET',
      url: '/api/plans?product=kap',
      cookies: { [TEST_COOKIE_NAME]: cookie },
    });
    expect(allList.json().plans).toHaveLength(1);

    const audits = await app.db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(2);
    expect(audits.map((a) => a.action)).toEqual([
      AUDIT_ACTIONS.PLAN_UPDATED,
      AUDIT_ACTIONS.PLAN_CREATED,
    ]);
  });
});
