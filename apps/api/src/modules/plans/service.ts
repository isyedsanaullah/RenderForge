import type { RenderForgeDb } from '@renderforge/db';
import { AppError, getPgErrorCode } from '../../lib/errors.js';
import { AUDIT_ACTIONS } from '../audit/schema.js';
import { recordAudit } from '../audit/service.js';
import { findPlanById, insertPlan, listPlans, updatePlanById, type PlanRow } from './repo.js';
import {
  validateLimitsForProduct,
  type CreatePlanInput,
  type ListPlansQuery,
  type ProductKey,
  type UpdatePlanInput,
} from './schema.js';

export async function getPlans(db: RenderForgeDb, query: ListPlansQuery): Promise<PlanRow[]> {
  return listPlans(db, query);
}

export async function createPlan(
  db: RenderForgeDb,
  input: CreatePlanInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<PlanRow> {
  const cleanLimits = validateLimitsForProduct(input.product, input.limits);

  let created: PlanRow;
  try {
    created = await insertPlan(db, {
      product: input.product,
      slug: input.slug,
      name: input.name,
      pricePaisa: input.pricePaisa,
      billingCycle: input.billingCycle,
      limits: cleanLimits,
      isActive: input.isActive ?? true,
    });
  } catch (err) {
    if (getPgErrorCode(err) === '23505') {
      throw new AppError(
        409,
        'PLAN_SLUG_EXISTS',
        `Plan slug "${input.slug}" already exists for ${input.product}`
      );
    }
    throw err;
  }

  await recordAudit(db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.PLAN_CREATED,
    details: { planId: created.id, product: created.product, slug: created.slug },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return created;
}

export async function updatePlan(
  db: RenderForgeDb,
  planId: string,
  input: UpdatePlanInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<PlanRow> {
  const existing = await findPlanById(db, planId);
  if (!existing) {
    throw new AppError(404, 'PLAN_NOT_FOUND', 'Plan not found');
  }

  const patch: Partial<typeof existing> = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.pricePaisa !== undefined) patch.pricePaisa = input.pricePaisa;
  if (input.billingCycle !== undefined) patch.billingCycle = input.billingCycle;
  if (input.isActive !== undefined) patch.isActive = input.isActive;
  if (input.limits !== undefined) {
    try {
      patch.limits = validateLimitsForProduct(existing.product as ProductKey, input.limits);
    } catch (err) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        err instanceof Error ? err.message : 'Invalid plan limits'
      );
    }
  }

  const updated = await updatePlanById(db, planId, patch);
  if (!updated) {
    throw new AppError(404, 'PLAN_NOT_FOUND', 'Plan not found');
  }

  await recordAudit(db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.PLAN_UPDATED,
    details: { planId: updated.id, changes: patch },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return updated;
}
