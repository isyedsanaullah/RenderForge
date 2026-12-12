import { and, asc, eq, plans, type RenderForgeDb } from '@renderforge/db';
import type { ListPlansQuery } from './schema.js';

export type PlanRow = typeof plans.$inferSelect;

export async function listPlans(db: RenderForgeDb, query: ListPlansQuery): Promise<PlanRow[]> {
  const conditions = [];
  if (query.product) {
    conditions.push(eq(plans.product, query.product));
  }
  if (query.activeOnly === true) {
    conditions.push(eq(plans.isActive, true));
  }

  return db
    .select()
    .from(plans)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(asc(plans.product), asc(plans.pricePaisa), asc(plans.slug));
}

export async function findPlanById(db: RenderForgeDb, id: string): Promise<PlanRow | undefined> {
  const rows = await db.select().from(plans).where(eq(plans.id, id)).limit(1);
  return rows[0];
}

export async function insertPlan(
  db: RenderForgeDb,
  data: typeof plans.$inferInsert
): Promise<PlanRow> {
  const rows = await db.insert(plans).values(data).returning();
  return rows[0]!;
}

export async function updatePlanById(
  db: RenderForgeDb,
  id: string,
  patch: Partial<typeof plans.$inferInsert>
): Promise<PlanRow | undefined> {
  const rows = await db.update(plans).set(patch).where(eq(plans.id, id)).returning();
  return rows[0];
}
