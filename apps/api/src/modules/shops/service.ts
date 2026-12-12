import type { AppInstance } from '../../app.js';
import { decryptSecret, encryptSecret } from '../../lib/crypto.js';
import { AppError, getPgErrorCode } from '../../lib/errors.js';
import { addDaysToDate, getPktToday } from '../../lib/pkt-date.js';
import { ProductError, type ActorCtx, type ProductKey } from '../../products/types.js';
import { AUDIT_ACTIONS } from '../audit/schema.js';
import { recordAudit } from '../audit/service.js';
import { findPlanById } from '../plans/repo.js';
import {
  findPlanByProductSlug,
  findShopByExternal,
  findShopById,
  insertShop,
  listShops,
  updateShopById,
  type PlanRow,
  type ShopRow,
} from './repo.js';
import type {
  ChangeShopPlanInput,
  ChangeShopStatusInput,
  CreateShopRequest,
  ListShopsQuery,
} from './schema.js';
import {
  mapStatusToProduct,
  maskCnicFromLast4,
  normalizeCnic,
  normalizePkPhone,
} from './validators.js';

export interface PublicShopDto {
  id: string;
  product: string;
  externalId: string | null;
  slug: string;
  name: string;
  ownerName: string | null;
  ownerCnicMasked: string | null;
  hasCnic: boolean;
  ownerPhone: string | null;
  ownerEmail: string;
  logoUrl: string | null;
  status: string;
  statusReason: string | null;
  planId: string | null;
  plan: PlanRow | null;
  trialEndsAt: string | null;
  paidUntil: string | null;
  isProtected: boolean;
  syncState: string;
  lastSyncError: string | null;
  lastSyncedAt: string | null;
  dbLabel: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export function serializeShop(shop: ShopRow, plan: PlanRow | null): PublicShopDto {
  return {
    id: shop.id,
    product: shop.product,
    externalId: shop.externalId,
    slug: shop.slug,
    name: shop.name,
    ownerName: shop.ownerName,
    ownerCnicMasked: maskCnicFromLast4(shop.ownerCnicLast4),
    hasCnic: Boolean(shop.ownerCnicEnc),
    ownerPhone: shop.ownerPhone,
    ownerEmail: shop.ownerEmail,
    logoUrl: shop.logoUrl,
    status: shop.status,
    statusReason: shop.statusReason,
    planId: shop.planId,
    plan,
    trialEndsAt: shop.trialEndsAt,
    paidUntil: shop.paidUntil,
    isProtected: shop.isProtected,
    syncState: shop.syncState,
    lastSyncError: shop.lastSyncError,
    lastSyncedAt: shop.lastSyncedAt ? shop.lastSyncedAt.toISOString() : null,
    dbLabel: shop.dbLabel,
    notes: shop.notes,
    createdAt: shop.createdAt.toISOString(),
    updatedAt: shop.updatedAt.toISOString(),
  };
}

export async function pushDesiredState(
  app: AppInstance,
  shopId: string,
  ctx: { actor: 'admin' | 'system'; adminId?: string | null; ip?: string | null; requestId: string }
): Promise<ShopRow> {
  const row = await findShopById(app.db, shopId);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  const { shop, plan } = row;

  if (shop.status === 'provisioning' || !shop.externalId) {
    return shop;
  }

  const adapter = app.products.getAdapter(shop.product as ProductKey);
  const now = new Date();
  const actorCtx: ActorCtx = { actor: ctx.actor, requestId: ctx.requestId };

  try {
    await adapter.pushState(
      shop.externalId,
      {
        status: mapStatusToProduct(
          shop.status as 'trial' | 'pending' | 'active' | 'suspended' | 'archived'
        ),
        statusReason: shop.statusReason,
        planSlug: plan?.slug ?? 'custom',
        limits: plan?.limits ?? {},
        paidUntil: shop.paidUntil,
      },
      actorCtx
    );

    const updated = await updateShopById(app.db, shop.id, {
      syncState: 'ok',
      lastSyncError: null,
      lastSyncedAt: now,
      updatedAt: now,
    });
    return updated ?? shop;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Failed to push desired state';
    const updated = await updateShopById(app.db, shop.id, {
      syncState: 'error',
      lastSyncError: errMsg,
      updatedAt: now,
    });

    await recordAudit(app.db, {
      actor: ctx.actor,
      adminId: ctx.adminId ?? null,
      action: AUDIT_ACTIONS.PRODUCT_PUSH_FAILED,
      shopId: shop.id,
      details: { product: shop.product, message: errMsg },
      ip: ctx.ip ?? null,
      requestId: ctx.requestId,
    });

    return updated ?? shop;
  }
}

export async function getShops(app: AppInstance, query: ListShopsQuery): Promise<PublicShopDto[]> {
  const rows = await listShops(app.db, query);
  return rows.map((r) => serializeShop(r.shop, r.plan));
}

export async function getShopDetail(app: AppInstance, id: string): Promise<PublicShopDto> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  return serializeShop(row.shop, row.plan);
}

export async function getShopLiveMetrics(app: AppInstance, id: string, requestId: string) {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  if (!row.shop.externalId) {
    throw new AppError(400, 'SHOP_NOT_PROVISIONED', 'Shop has not been provisioned yet');
  }
  const adapter = app.products.getAdapter(row.shop.product as ProductKey);
  return adapter.getShop(row.shop.externalId, { actor: 'admin', requestId });
}

export async function revealShopCnic(
  app: AppInstance,
  id: string,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<string> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  if (!row.shop.ownerCnicEnc) {
    throw new AppError(404, 'CNIC_NOT_SET', 'No CNIC stored for this shop');
  }

  const cnic = decryptSecret(row.shop.ownerCnicEnc, app.env.RF_ENC_KEY);

  await recordAudit(app.db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.SHOP_CNIC_VIEWED,
    shopId: row.shop.id,
    details: { slug: row.shop.slug },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return cnic;
}

export async function createShopWithProvisioning(
  app: AppInstance,
  input: CreateShopRequest,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<{ shop: PublicShopDto; loginUrl: string; temporaryPassword: string }> {
  const adapter = app.products.getAdapter(input.product);
  const plan = await findPlanById(app.db, input.planId);
  if (!plan || plan.product !== input.product || !plan.isActive) {
    throw new AppError(400, 'INVALID_PLAN', 'Selected plan is unavailable for this product');
  }

  const { normalized: cnicNormalized, last4 } = normalizeCnic(input.cnic);
  const ownerCnicEnc = encryptSecret(cnicNormalized, app.env.RF_ENC_KEY);
  const ownerPhone = normalizePkPhone(input.ownerPhone);
  const ownerEmail = input.ownerEmail.trim().toLowerCase();

  const trialEndsAt =
    input.status === 'trial' ? addDaysToDate(getPktToday(), input.trialDays ?? 14) : null;
  const paidUntil = trialEndsAt;

  let provisionedRow: ShopRow;
  try {
    provisionedRow = await insertShop(app.db, {
      product: input.product,
      slug: input.slug,
      name: input.companyName,
      ownerName: input.ownerName,
      ownerCnicEnc,
      ownerCnicLast4: last4,
      ownerPhone,
      ownerEmail,
      logoUrl: input.logoUrl,
      status: 'provisioning',
      planId: plan.id,
      trialEndsAt,
      paidUntil,
      isProtected: false,
      syncState: 'pending',
      dbLabel: input.dbLabel ?? null,
      notes: input.notes ?? null,
    });
  } catch (err) {
    if (getPgErrorCode(err) === '23505') {
      throw new AppError(409, 'SHOP_SLUG_EXISTS', `Shop slug "${input.slug}" already exists`);
    }
    throw err;
  }

  await recordAudit(app.db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.SHOP_CREATE_REQUESTED,
    shopId: provisionedRow.id,
    details: { product: input.product, slug: input.slug, planSlug: plan.slug },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  try {
    // CNIC is NEVER sent to product services
    const result = await adapter.createShop(
      {
        panelShopId: provisionedRow.id,
        slug: input.slug,
        companyName: input.companyName,
        ownerName: input.ownerName,
        ownerEmail,
        ownerPhone,
        logoUrl: input.logoUrl,
        mongoUri: input.mongoUri,
        planSlug: plan.slug,
        limits: plan.limits,
        status: input.status === 'pending' ? 'pending' : 'active',
        paidUntil,
      },
      { actor: 'admin', requestId: ctx.requestId }
    );

    const now = new Date();
    const updated = await updateShopById(app.db, provisionedRow.id, {
      externalId: result.externalId,
      status: input.status,
      syncState: 'ok',
      lastSyncError: null,
      lastSyncedAt: now,
      updatedAt: now,
    });

    await recordAudit(app.db, {
      actor: 'admin',
      adminId: ctx.adminId,
      action: AUDIT_ACTIONS.SHOP_CREATE_SUCCEEDED,
      shopId: provisionedRow.id,
      details: { externalId: result.externalId, slug: input.slug },
      ip: ctx.ip,
      requestId: ctx.requestId,
    });

    return {
      shop: serializeShop(updated!, plan),
      loginUrl: result.loginUrl,
      temporaryPassword: result.temporaryPassword,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Provisioning failed';
    const now = new Date();
    await updateShopById(app.db, provisionedRow.id, {
      syncState: 'error',
      lastSyncError: errMsg,
      updatedAt: now,
    });

    await recordAudit(app.db, {
      actor: 'admin',
      adminId: ctx.adminId,
      action: AUDIT_ACTIONS.SHOP_CREATE_FAILED,
      shopId: provisionedRow.id,
      details: { slug: input.slug, message: errMsg },
      ip: ctx.ip,
      requestId: ctx.requestId,
    });

    if (err instanceof ProductError) {
      throw new AppError(err.statusCode ?? 502, err.code, err.message);
    }
    throw new AppError(502, 'SHOP_PROVISION_FAILED', errMsg);
  }
}

export async function retryShopSyncOrProvisioning(
  app: AppInstance,
  id: string,
  mongoUri: string | undefined,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<{ shop: PublicShopDto; loginUrl?: string; temporaryPassword?: string }> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  const { shop, plan } = row;

  if (shop.status === 'provisioning') {
    if (shop.product === 'kap' && !mongoUri) {
      throw new AppError(
        400,
        'MONGO_URI_REQUIRED',
        'mongoUri is required to retry provisioning a KAP shop'
      );
    }
    if (!shop.ownerName || !shop.ownerPhone || !shop.logoUrl || !plan) {
      throw new AppError(400, 'INCOMPLETE_ONBOARDING', 'Shop onboarding data or plan is missing');
    }

    const adapter = app.products.getAdapter(shop.product as ProductKey);
    try {
      const result = await adapter.createShop(
        {
          panelShopId: shop.id,
          slug: shop.slug,
          companyName: shop.name,
          ownerName: shop.ownerName,
          ownerEmail: shop.ownerEmail,
          ownerPhone: shop.ownerPhone,
          logoUrl: shop.logoUrl,
          mongoUri,
          planSlug: plan.slug,
          limits: plan.limits,
          status: 'active',
          paidUntil: shop.paidUntil,
        },
        { actor: 'admin', requestId: ctx.requestId }
      );

      const now = new Date();
      const updated = await updateShopById(app.db, shop.id, {
        externalId: result.externalId,
        status: shop.trialEndsAt ? 'trial' : 'active',
        syncState: 'ok',
        lastSyncError: null,
        lastSyncedAt: now,
        updatedAt: now,
      });

      await recordAudit(app.db, {
        actor: 'admin',
        adminId: ctx.adminId,
        action: AUDIT_ACTIONS.SHOP_CREATE_SUCCEEDED,
        shopId: shop.id,
        details: { externalId: result.externalId, retried: true },
        ip: ctx.ip,
        requestId: ctx.requestId,
      });

      return {
        shop: serializeShop(updated!, plan),
        loginUrl: result.loginUrl,
        temporaryPassword: result.temporaryPassword,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Retry provisioning failed';
      await updateShopById(app.db, shop.id, {
        syncState: 'error',
        lastSyncError: errMsg,
        updatedAt: new Date(),
      });
      if (err instanceof ProductError) {
        throw new AppError(err.statusCode ?? 502, err.code, err.message);
      }
      throw new AppError(502, 'SHOP_PROVISION_FAILED', errMsg);
    }
  }

  const pushed = await pushDesiredState(app, shop.id, {
    actor: 'admin',
    adminId: ctx.adminId,
    ip: ctx.ip,
    requestId: ctx.requestId,
  });
  return { shop: serializeShop(pushed, plan) };
}

export async function updateShopStatus(
  app: AppInstance,
  id: string,
  input: ChangeShopStatusInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<PublicShopDto> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  const { shop, plan } = row;

  if (shop.isProtected && input.confirmName !== shop.name) {
    throw new AppError(
      400,
      'CONFIRM_NAME_REQUIRED',
      `Changing protected shop status requires confirmName matching "${shop.name}"`
    );
  }

  const now = new Date();
  await updateShopById(app.db, shop.id, {
    status: input.status,
    statusReason: input.statusReason,
    updatedAt: now,
  });

  await recordAudit(app.db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.SHOP_STATUS_CHANGED,
    shopId: shop.id,
    details: { from: shop.status, to: input.status, reason: input.statusReason },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  const synced = await pushDesiredState(app, shop.id, {
    actor: 'admin',
    adminId: ctx.adminId,
    ip: ctx.ip,
    requestId: ctx.requestId,
  });
  return serializeShop(synced, plan);
}

export async function updateShopPlan(
  app: AppInstance,
  id: string,
  input: ChangeShopPlanInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<PublicShopDto> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  const newPlan = await findPlanById(app.db, input.planId);
  if (!newPlan || newPlan.product !== row.shop.product || !newPlan.isActive) {
    throw new AppError(400, 'INVALID_PLAN', 'Selected plan is unavailable for this product');
  }

  await updateShopById(app.db, row.shop.id, {
    planId: newPlan.id,
    updatedAt: new Date(),
  });

  await recordAudit(app.db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.SHOP_PLAN_CHANGED,
    shopId: row.shop.id,
    details: { fromPlanId: row.shop.planId, toPlanId: newPlan.id, slug: newPlan.slug },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  const synced = await pushDesiredState(app, row.shop.id, {
    actor: 'admin',
    adminId: ctx.adminId,
    ip: ctx.ip,
    requestId: ctx.requestId,
  });
  return serializeShop(synced, newPlan);
}

export async function resetShopOwnerPassword(
  app: AppInstance,
  id: string,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<{ temporaryPassword: string }> {
  const row = await findShopById(app.db, id);
  if (!row) {
    throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
  }
  const { shop } = row;

  if (shop.isProtected) {
    throw new AppError(403, 'PROTECTED_SHOP', 'Cannot reset password for a protected live shop');
  }
  if (!shop.externalId) {
    throw new AppError(400, 'SHOP_NOT_PROVISIONED', 'Shop has not been provisioned yet');
  }

  const adapter = app.products.getAdapter(shop.product as ProductKey);
  try {
    const res = await adapter.resetOwnerPassword(shop.externalId, {
      actor: 'admin',
      requestId: ctx.requestId,
    });

    await recordAudit(app.db, {
      actor: 'admin',
      adminId: ctx.adminId,
      action: AUDIT_ACTIONS.SHOP_PASSWORD_RESET,
      shopId: shop.id,
      details: { slug: shop.slug },
      ip: ctx.ip,
      requestId: ctx.requestId,
    });

    return res;
  } catch (err) {
    if (err instanceof ProductError) {
      throw new AppError(err.statusCode ?? 502, err.code, err.message);
    }
    throw err;
  }
}

export async function syncShopsFromProducts(
  app: AppInstance,
  ctx: { adminId: string; ip: string | null; requestId: string }
): Promise<{ synced: number }> {
  let syncedCount = 0;
  const products = app.products.getConfiguredProducts();
  const now = new Date();

  for (const product of products) {
    const adapter = app.products.getAdapter(product);
    const snapshots = await adapter.listShops({ actor: 'admin', requestId: ctx.requestId });

    for (const snap of snapshots) {
      const plan = snap.planSlug
        ? await findPlanByProductSlug(app.db, product, snap.planSlug)
        : undefined;
      const existing = await findShopByExternal(app.db, product, snap.externalId);

      if (!existing) {
        await insertShop(app.db, {
          product,
          externalId: snap.externalId,
          slug: snap.slug,
          name: snap.name,
          ownerEmail: snap.ownerEmail,
          status: snap.status,
          planId: plan?.id ?? null,
          isProtected: snap.isProtected,
          syncState: 'ok',
          lastSyncedAt: now,
          dbLabel: snap.dbLabel ?? null,
        });
      } else {
        // Never overwrite already-populated onboarding fields (name, ownerName, CNIC, phone, logoUrl)
        await updateShopById(app.db, existing.id, {
          name: existing.name || snap.name,
          ownerEmail: existing.ownerEmail || snap.ownerEmail,
          status: snap.status,
          isProtected: snap.isProtected,
          planId: plan?.id ?? existing.planId,
          dbLabel: existing.dbLabel ?? snap.dbLabel ?? null,
          syncState: 'ok',
          lastSyncError: null,
          lastSyncedAt: now,
          updatedAt: now,
        });
      }
      syncedCount += 1;
    }
  }

  await recordAudit(app.db, {
    actor: 'admin',
    adminId: ctx.adminId,
    action: AUDIT_ACTIONS.SHOP_SYNC_RUN,
    details: { products, synced: syncedCount },
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return { synced: syncedCount };
}
