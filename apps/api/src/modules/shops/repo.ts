import {
  and,
  asc,
  eq,
  ilike,
  lt,
  or,
  plans,
  shops,
  type RenderForgeDb,
} from '@renderforge/db';
import { getPktToday } from '../../lib/pkt-date.js';
import type { ListShopsQuery } from './schema.js';

export type ShopRow = typeof shops.$inferSelect;
export type PlanRow = typeof plans.$inferSelect;

export interface ShopWithPlanRow {
  shop: ShopRow;
  plan: PlanRow | null;
}

export async function listShops(
  db: RenderForgeDb,
  query: ListShopsQuery
): Promise<ShopWithPlanRow[]> {
  const conditions = [];
  if (query.product) {
    conditions.push(eq(shops.product, query.product));
  }
  if (query.status) {
    conditions.push(eq(shops.status, query.status));
  }
  if (query.overdue) {
    const today = getPktToday();
    conditions.push(lt(shops.paidUntil, today));
  }
  if (query.search) {
    const pat = `%${query.search}%`;
    conditions.push(
      or(ilike(shops.name, pat), ilike(shops.slug, pat), ilike(shops.ownerEmail, pat))!
    );
  }

  return db
    .select({ shop: shops, plan: plans })
    .from(shops)
    .leftJoin(plans, eq(shops.planId, plans.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(shops.createdAt));
}

export async function findShopById(
  db: RenderForgeDb,
  id: string
): Promise<ShopWithPlanRow | undefined> {
  const rows = await db
    .select({ shop: shops, plan: plans })
    .from(shops)
    .leftJoin(plans, eq(shops.planId, plans.id))
    .where(eq(shops.id, id))
    .limit(1);
  return rows[0];
}

export async function findShopByExternal(
  db: RenderForgeDb,
  product: string,
  externalId: string
): Promise<ShopRow | undefined> {
  const rows = await db
    .select()
    .from(shops)
    .where(and(eq(shops.product, product), eq(shops.externalId, externalId)))
    .limit(1);
  return rows[0];
}

export async function findPlanByProductSlug(
  db: RenderForgeDb,
  product: string,
  slug: string
): Promise<PlanRow | undefined> {
  const rows = await db
    .select()
    .from(plans)
    .where(and(eq(plans.product, product), eq(plans.slug, slug)))
    .limit(1);
  return rows[0];
}

export async function insertShop(
  db: RenderForgeDb,
  data: typeof shops.$inferInsert
): Promise<ShopRow> {
  const rows = await db.insert(shops).values(data).returning();
  return rows[0]!;
}

export async function updateShopById(
  db: RenderForgeDb,
  id: string,
  patch: Partial<typeof shops.$inferInsert>
): Promise<ShopRow | undefined> {
  const rows = await db.update(shops).set(patch).where(eq(shops.id, id)).returning();
  return rows[0];
}
