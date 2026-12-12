import { and, gte, isNull, lt, payments, shops, sum } from '@renderforge/db';
import type { AppInstance } from '../../app.js';
import { addDaysToDate, getPktMonthBounds, getPktToday } from '../../lib/pkt-date.js';
import type { ProductKey } from '../../products/types.js';
import { requireAdmin } from '../auth/session.js';
import { maskCnicFromLast4 } from '../shops/validators.js';

export interface ProductHealthEntry {
  product: ProductKey;
  configured: boolean;
  status: 'healthy' | 'offline' | 'not_connected';
  latencyMs: number | null;
}

const HEALTH_CACHE_TTL_MS = 60_000;
const HEALTH_TIMEOUT_MS = 3_000;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Health check timed out')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

export function registerDashboardRoutes(app: AppInstance): void {
  const healthCache = new Map<ProductKey, { expiresAt: number; entry: ProductHealthEntry }>();

  async function checkProductHealth(
    product: ProductKey,
    requestId: string
  ): Promise<ProductHealthEntry> {
    if (!app.products.isProductConfigured(product)) {
      return { product, configured: false, status: 'not_connected', latencyMs: null };
    }

    const cached = healthCache.get(product);
    const nowMs = Date.now();
    if (cached && cached.expiresAt > nowMs) {
      return cached.entry;
    }

    const adapter = app.products.getAdapter(product);
    let entry: ProductHealthEntry;
    try {
      const res = await withTimeout(
        adapter.health({ actor: 'admin', requestId }),
        HEALTH_TIMEOUT_MS
      );
      entry = {
        product,
        configured: true,
        status: res.ok ? 'healthy' : 'offline',
        latencyMs: res.latencyMs,
      };
    } catch {
      entry = {
        product,
        configured: true,
        status: 'offline',
        latencyMs: null,
      };
    }

    healthCache.set(product, { expiresAt: nowMs + HEALTH_CACHE_TTL_MS, entry });
    return entry;
  }

  app.get('/api/dashboard', async (req, reply) => {
    requireAdmin(req);

    const todayPkt = getPktToday();
    const soonCutoff = addDaysToDate(todayPkt, 7);
    const { startIso, endIso } = getPktMonthBounds();

    const [allShops, monthSumRows, kapHealth, printqHealth] = await Promise.all([
      app.db.select().from(shops),
      app.db
        .select({ total: sum(payments.amountPaisa) })
        .from(payments)
        .where(
          and(
            isNull(payments.voidedAt),
            gte(payments.createdAt, startIso),
            lt(payments.createdAt, endIso)
          )
        ),
      checkProductHealth('kap', req.id),
      checkProductHealth('printq', req.id),
    ]);

    const counts: Record<string, Record<string, number>> = {
      kap: {},
      printq: {},
    };
    const expiringSoon = [];
    const overdue = [];
    const syncErrors = [];

    for (const s of allShops) {
      const bucket = counts[s.product] ?? (counts[s.product] = {});
      bucket[s.status] = (bucket[s.status] ?? 0) + 1;

      const summary = {
        id: s.id,
        product: s.product,
        slug: s.slug,
        name: s.name,
        ownerPhone: s.ownerPhone,
        ownerCnicMasked: maskCnicFromLast4(s.ownerCnicLast4),
        logoUrl: s.logoUrl,
        status: s.status,
        paidUntil: s.paidUntil,
        syncState: s.syncState,
        lastSyncError: s.lastSyncError,
      };

      if (s.syncState === 'error') {
        syncErrors.push(summary);
      }

      if (s.status !== 'archived' && s.paidUntil) {
        if (s.paidUntil < todayPkt) {
          overdue.push(summary);
        } else if (s.paidUntil <= soonCutoff) {
          expiringSoon.push(summary);
        }
      }
    }

    const collectedThisMonthPaisa = Number(monthSumRows[0]?.total ?? 0);

    return reply.code(200).send({
      totalShops: allShops.length,
      countsByProductAndStatus: counts,
      collectedThisMonthPaisa,
      expiringSoon,
      overdue,
      syncErrors,
      products: [kapHealth, printqHealth],
    });
  });

  app.get('/api/printq/agents', async (req, reply) => {
    requireAdmin(req);
    const adapter = app.products.findAdapter('printq');
    if (!adapter || !adapter.listAgents) {
      return reply.code(200).send({ configured: false, agents: [] });
    }
    const agents = await adapter.listAgents({ actor: 'admin', requestId: req.id });
    return reply.code(200).send({ configured: true, agents });
  });
}
