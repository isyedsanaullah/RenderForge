import { and, desc, eq, isNull, payments, shops, type RenderForgeDb } from '@renderforge/db';
import type { ListPaymentsQuery } from './schema.js';

export type PaymentRow = typeof payments.$inferSelect;

export interface PaymentWithShopSummary {
  payment: PaymentRow;
  shop: {
    id: string;
    product: string;
    slug: string;
    name: string;
    ownerName: string | null;
    ownerPhone: string | null;
    ownerEmail: string;
    logoUrl: string | null;
  };
}

export async function listPayments(
  db: RenderForgeDb,
  query: ListPaymentsQuery
): Promise<PaymentWithShopSummary[]> {
  const conditions = [];
  if (query.shopId) {
    conditions.push(eq(payments.shopId, query.shopId));
  }
  if (!query.includeVoided) {
    conditions.push(isNull(payments.voidedAt));
  }

  return db
    .select({
      payment: payments,
      shop: {
        id: shops.id,
        product: shops.product,
        slug: shops.slug,
        name: shops.name,
        ownerName: shops.ownerName,
        ownerPhone: shops.ownerPhone,
        ownerEmail: shops.ownerEmail,
        logoUrl: shops.logoUrl,
      },
    })
    .from(payments)
    .innerJoin(shops, eq(payments.shopId, shops.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(payments.createdAt));
}

export async function findPaymentById(
  db: RenderForgeDb,
  id: string
): Promise<PaymentWithShopSummary | undefined> {
  const rows = await db
    .select({
      payment: payments,
      shop: {
        id: shops.id,
        product: shops.product,
        slug: shops.slug,
        name: shops.name,
        ownerName: shops.ownerName,
        ownerPhone: shops.ownerPhone,
        ownerEmail: shops.ownerEmail,
        logoUrl: shops.logoUrl,
      },
    })
    .from(payments)
    .innerJoin(shops, eq(payments.shopId, shops.id))
    .where(eq(payments.id, id))
    .limit(1);
  return rows[0];
}
