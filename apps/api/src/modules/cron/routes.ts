import crypto from 'node:crypto';
import { and, eq, inArray, lt, shops } from '@renderforge/db';
import type { AppInstance } from '../../app.js';
import { AppError } from '../../lib/errors.js';
import { addDaysToDate, getPktToday } from '../../lib/pkt-date.js';
import { AUDIT_ACTIONS } from '../audit/schema.js';
import { recordAudit } from '../audit/service.js';
import { pushDesiredState } from '../shops/service.js';

function timingSafeMatch(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  const a = Buffer.from(actual, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function registerCronRoutes(app: AppInstance): void {
  app.post('/api/cron/auto-suspend', async (req, reply) => {
    if (!app.env.CRON_SECRET || !app.env.AUTO_SUSPEND_AFTER_DAYS) {
      return reply.code(404).send({
        error: {
          code: 'NOT_FOUND',
          message: 'Auto-suspend cron is disabled',
        },
      });
    }

    const headerRaw = req.headers['x-cron-secret'];
    const headerVal = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;

    if (!timingSafeMatch(headerVal, app.env.CRON_SECRET)) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid cron secret');
    }

    const cutoffDate = addDaysToDate(getPktToday(), -app.env.AUTO_SUSPEND_AFTER_DAYS);

    const eligible = await app.db
      .select()
      .from(shops)
      .where(
        and(
          inArray(shops.status, ['active', 'trial']),
          eq(shops.isProtected, false),
          lt(shops.paidUntil, cutoffDate)
        )
      );

    const now = new Date();
    const shopIds: string[] = [];

    for (const shop of eligible) {
      await app.db
        .update(shops)
        .set({
          status: 'suspended',
          statusReason: 'Subscription overdue',
          updatedAt: now,
        })
        .where(eq(shops.id, shop.id));

      await recordAudit(app.db, {
        actor: 'system',
        action: AUDIT_ACTIONS.SHOP_STATUS_CHANGED,
        shopId: shop.id,
        details: {
          from: shop.status,
          to: 'suspended',
          reason: 'Subscription overdue',
          cutoffDate,
        },
        ip: req.ip ?? null,
        requestId: req.id,
      });

      await pushDesiredState(app, shop.id, {
        actor: 'system',
        ip: req.ip ?? null,
        requestId: req.id,
      });

      shopIds.push(shop.id);
    }

    return reply.code(200).send({
      ok: true,
      cutoffDate,
      suspendedCount: shopIds.length,
      shopIds,
    });
  });
}
