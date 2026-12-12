import { and, eq, isNull, max, payments, shops, sql, type RenderForgeDb } from '@renderforge/db';
import type { AppInstance } from '../../app.js';
import { AppError, getPgErrorCode } from '../../lib/errors.js';
import { getPktYear } from '../../lib/pkt-date.js';
import { AUDIT_ACTIONS } from '../audit/schema.js';
import { recordAudit } from '../audit/service.js';
import { pushDesiredState } from '../shops/service.js';
import { findPaymentById, listPayments, type PaymentRow } from './repo.js';
import type { CreatePaymentInput, ListPaymentsQuery, VoidPaymentInput } from './schema.js';

function serializePayment(p: PaymentRow) {
  return {
    ...p,
    voidedAt: p.voidedAt ? p.voidedAt.toISOString() : null,
    createdAt: p.createdAt.toISOString(),
  };
}

async function recomputeShopPaidUntil(
  tx: Pick<RenderForgeDb, 'select' | 'update'>,
  shopId: string,
  trialEndsAt: string | null
): Promise<string | null> {
  const agg = await tx
    .select({ maxTo: max(payments.periodTo) })
    .from(payments)
    .where(and(eq(payments.shopId, shopId), isNull(payments.voidedAt)));

  const nextPaidUntil = agg[0]?.maxTo ?? trialEndsAt ?? null;
  await tx
    .update(shops)
    .set({ paidUntil: nextPaidUntil, updatedAt: new Date() })
    .where(eq(shops.id, shopId));
  return nextPaidUntil;
}

export async function getPayments(app: AppInstance, query: ListPaymentsQuery) {
  const rows = await listPayments(app.db, query);
  return rows.map((r) => ({
    ...serializePayment(r.payment),
    shop: r.shop,
  }));
}

export async function getPaymentDetail(app: AppInstance, id: string) {
  const found = await findPaymentById(app.db, id);
  if (!found) {
    throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
  }
  return {
    ...serializePayment(found.payment),
    shop: found.shop,
  };
}

export async function recordPayment(
  app: AppInstance,
  input: CreatePaymentInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
) {
  const txResult = await app.db.transaction(async (tx) => {
    const shopRows = await tx
      .select()
      .from(shops)
      .where(eq(shops.id, input.shopId))
      .limit(1);
    const shop = shopRows[0];
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found');
    }

    const seqRows = await tx.execute(sql`SELECT nextval('invoice_seq')::text AS seq`);
    const seqNum = Number((seqRows[0] as { seq?: string } | undefined)?.seq ?? 1);
    const invoiceNo = `RF-${getPktYear()}-${String(seqNum).padStart(5, '0')}`;

    let inserted: PaymentRow;
    try {
      const rows = await tx
        .insert(payments)
        .values({
          invoiceNo,
          shopId: shop.id,
          amountPaisa: input.amountPaisa,
          method: input.method,
          reference: input.reference ?? null,
          periodFrom: input.periodFrom,
          periodTo: input.periodTo,
          notes: input.notes ?? null,
          recordedBy: ctx.adminId,
        })
        .returning();
      inserted = rows[0]!;
    } catch (err) {
      if (getPgErrorCode(err) === '23505') {
        throw new AppError(
          409,
          'DUPLICATE_PAYMENT_REFERENCE',
          'A non-voided payment with this method and reference already exists'
        );
      }
      throw err;
    }

    const paidUntil = await recomputeShopPaidUntil(tx, shop.id, shop.trialEndsAt);

    await recordAudit(tx, {
      actor: 'admin',
      adminId: ctx.adminId,
      action: AUDIT_ACTIONS.PAYMENT_RECORDED,
      shopId: shop.id,
      details: {
        paymentId: inserted.id,
        invoiceNo: inserted.invoiceNo,
        amountPaisa: inserted.amountPaisa,
        method: inserted.method,
        periodFrom: inserted.periodFrom,
        periodTo: inserted.periodTo,
      },
      ip: ctx.ip,
      requestId: ctx.requestId,
    });

    return { payment: inserted, paidUntil };
  });

  await pushDesiredState(app, input.shopId, {
    actor: 'admin',
    adminId: ctx.adminId,
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return {
    payment: serializePayment(txResult.payment),
    paidUntil: txResult.paidUntil,
  };
}

export async function voidPayment(
  app: AppInstance,
  paymentId: string,
  input: VoidPaymentInput,
  ctx: { adminId: string; ip: string | null; requestId: string }
) {
  const txResult = await app.db.transaction(async (tx) => {
    const payRows = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    const existing = payRows[0];
    if (!existing) {
      throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment not found');
    }
    if (existing.voidedAt !== null) {
      throw new AppError(409, 'ALREADY_VOIDED', 'Payment has already been voided');
    }

    const shopRows = await tx
      .select()
      .from(shops)
      .where(eq(shops.id, existing.shopId))
      .limit(1);
    const shop = shopRows[0]!;

    const now = new Date();
    const updatedRows = await tx
      .update(payments)
      .set({
        voidedAt: now,
        voidReason: input.voidReason,
        voidedBy: ctx.adminId,
      })
      .where(eq(payments.id, paymentId))
      .returning();

    const paidUntil = await recomputeShopPaidUntil(tx, shop.id, shop.trialEndsAt);

    await recordAudit(tx, {
      actor: 'admin',
      adminId: ctx.adminId,
      action: AUDIT_ACTIONS.PAYMENT_VOIDED,
      shopId: shop.id,
      details: {
        paymentId,
        invoiceNo: existing.invoiceNo,
        voidReason: input.voidReason,
        newPaidUntil: paidUntil,
      },
      ip: ctx.ip,
      requestId: ctx.requestId,
    });

    return { payment: updatedRows[0]!, paidUntil, shopId: shop.id };
  });

  await pushDesiredState(app, txResult.shopId, {
    actor: 'admin',
    adminId: ctx.adminId,
    ip: ctx.ip,
    requestId: ctx.requestId,
  });

  return {
    payment: serializePayment(txResult.payment),
    paidUntil: txResult.paidUntil,
  };
}
