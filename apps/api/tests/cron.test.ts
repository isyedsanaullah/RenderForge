import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditLogs, desc, eq, plans, shops } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { addDaysToDate, getPktToday } from '../src/lib/pkt-date.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import { FakeProductAdapter } from '../src/products/fake.js';
import { createProductRegistry } from '../src/products/index.js';
import { makeTestEnv, truncateTestTables } from './helpers/test-db.js';

describe('POST /api/cron/auto-suspend', () => {
  const CRON_SECRET = 'cron-super-secret-value-32chars';

  it('returns 404 when CRON_SECRET or AUTO_SUSPEND_AFTER_DAYS is unset', async () => {
    const appDisabled = await buildApp({ env: makeTestEnv(), slowdownBaseMs: 0 });
    try {
      const res = await appDisabled.inject({
        method: 'POST',
        url: '/api/cron/auto-suspend',
      });
      expect(res.statusCode).toBe(404);
    } finally {
      await appDisabled.close();
    }
  });

  describe('when configured', () => {
    const fakeKap = new FakeProductAdapter('kap', [
      {
        externalId: 'kap',
        slug: 'kap',
        name: 'Karachi Auto Parts',
        ownerEmail: 'admin@kap.com',
        status: 'active',
        planSlug: 'starter',
        isProtected: true,
      },
      {
        externalId: 'overdue-shop',
        slug: 'overdue-shop',
        name: 'Overdue Traders',
        ownerEmail: 'o@shop.pk',
        status: 'active',
        planSlug: 'starter',
        isProtected: false,
      },
      {
        externalId: 'current-shop',
        slug: 'current-shop',
        name: 'Current Traders',
        ownerEmail: 'c@shop.pk',
        status: 'active',
        planSlug: 'starter',
        isProtected: false,
      },
    ]);

    const env = makeTestEnv({
      CRON_SECRET,
      AUTO_SUSPEND_AFTER_DAYS: 7,
    });
    let app: AppInstance;
    let protectedId = '';
    let overdueId = '';
    let currentId = '';

    beforeAll(async () => {
      await truncateTestTables();
      app = await buildApp({
        env,
        slowdownBaseMs: 0,
        products: createProductRegistry(env, { kap: fakeKap }),
      });

      const [plan] = await app.db
        .insert(plans)
        .values({
          product: 'kap',
          slug: 'starter',
          name: 'Starter',
          pricePaisa: 500000,
          billingCycle: 'monthly',
          limits: {},
        })
        .returning();

      const today = getPktToday();

      const [pShop] = await app.db
        .insert(shops)
        .values({
          product: 'kap',
          externalId: 'kap',
          slug: 'kap',
          name: 'Karachi Auto Parts',
          ownerEmail: 'admin@kap.com',
          status: 'active',
          paidUntil: addDaysToDate(today, -30),
          isProtected: true,
          planId: plan!.id,
        })
        .returning();
      protectedId = pShop!.id;

      const [oShop] = await app.db
        .insert(shops)
        .values({
          product: 'kap',
          externalId: 'overdue-shop',
          slug: 'overdue-shop',
          name: 'Overdue Traders',
          ownerEmail: 'o@shop.pk',
          status: 'active',
          paidUntil: addDaysToDate(today, -10),
          isProtected: false,
          planId: plan!.id,
        })
        .returning();
      overdueId = oShop!.id;

      const [cShop] = await app.db
        .insert(shops)
        .values({
          product: 'kap',
          externalId: 'current-shop',
          slug: 'current-shop',
          name: 'Current Traders',
          ownerEmail: 'c@shop.pk',
          status: 'active',
          paidUntil: addDaysToDate(today, -3),
          isProtected: false,
          planId: plan!.id,
        })
        .returning();
      currentId = cShop!.id;
    });

    afterAll(async () => {
      await truncateTestTables();
      await app.close();
    });

    it('rejects wrong X-Cron-Secret (401), skips protected/grace shops, and suspends overdue shops with actor=system', async () => {
      const bad = await app.inject({
        method: 'POST',
        url: '/api/cron/auto-suspend',
        headers: { 'x-cron-secret': 'wrong-secret' },
      });
      expect(bad.statusCode).toBe(401);

      const ok = await app.inject({
        method: 'POST',
        url: '/api/cron/auto-suspend',
        headers: { 'x-cron-secret': CRON_SECRET },
      });
      expect(ok.statusCode).toBe(200);
      expect(ok.json().suspendedCount).toBe(1);
      expect(ok.json().shopIds).toEqual([overdueId]);

      const [pAfter] = await app.db.select().from(shops).where(eq(shops.id, protectedId));
      const [oAfter] = await app.db.select().from(shops).where(eq(shops.id, overdueId));
      const [cAfter] = await app.db.select().from(shops).where(eq(shops.id, currentId));

      expect(pAfter?.status).toBe('active');
      expect(oAfter?.status).toBe('suspended');
      expect(oAfter?.statusReason).toBe('Subscription overdue');
      expect(cAfter?.status).toBe('active');

      // FakeProductAdapter received pushState for overdue-shop
      expect(fakeKap.shops.get('overdue-shop')?.status).toBe('suspended');

      const [auditRow] = await app.db
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.id))
        .limit(1);
      expect(auditRow?.actor).toBe('system');
      expect(auditRow?.action).toBe(AUDIT_ACTIONS.SHOP_STATUS_CHANGED);
      expect(auditRow?.shopId).toBe(overdueId);
    });
  });
});
