import { desc, sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  date,
  index,
  inet,
  jsonb,
  pgSequence,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const adminUsers = pgTable('admin_users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  totpSecretEnc: text('totp_secret_enc'),
  totpLastStep: bigint('totp_last_step', { mode: 'number' }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const adminRecoveryCodes = pgTable('admin_recovery_codes', {
  id: uuid('id').primaryKey().defaultRandom(),
  adminId: uuid('admin_id')
    .notNull()
    .references(() => adminUsers.id),
  codeHash: text('code_hash').notNull(),
  usedAt: timestamp('used_at', { withTimezone: true }),
});

export const adminSessions = pgTable('admin_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  adminId: uuid('admin_id')
    .notNull()
    .references(() => adminUsers.id),
  totpVerifiedAt: timestamp('totp_verified_at', { withTimezone: true }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
  ip: inet('ip'),
  userAgent: text('user_agent'),
});

export const plans = pgTable(
  'plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    product: text('product').notNull(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    pricePaisa: bigint('price_paisa', { mode: 'number' }).notNull(),
    billingCycle: text('billing_cycle').notNull(),
    limits: jsonb('limits').$type<Record<string, number>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
  },
  (t) => [
    unique('plans_product_slug_uniq').on(t.product, t.slug),
    check('plans_price_paisa_chk', sql`${t.pricePaisa} >= 0`),
    check('plans_billing_cycle_chk', sql`${t.billingCycle} in ('monthly','yearly')`),
  ]
);

export const shops = pgTable(
  'shops',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    product: text('product').notNull(),
    externalId: text('external_id'),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    ownerName: text('owner_name'),
    ownerCnicEnc: text('owner_cnic_enc'),
    ownerCnicLast4: text('owner_cnic_last4'),
    ownerPhone: text('owner_phone'),
    ownerEmail: text('owner_email').notNull(),
    logoUrl: text('logo_url'),
    status: text('status').notNull(),
    statusReason: text('status_reason'),
    planId: uuid('plan_id').references(() => plans.id),
    trialEndsAt: date('trial_ends_at', { mode: 'string' }),
    paidUntil: date('paid_until', { mode: 'string' }),
    isProtected: boolean('is_protected').notNull().default(false),
    syncState: text('sync_state').notNull().default('ok'),
    lastSyncError: text('last_sync_error'),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    dbLabel: text('db_label'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('shops_product_slug_uniq').on(t.product, t.slug),
    unique('shops_product_external_id_uniq').on(t.product, t.externalId),
    index('shops_status_idx').on(t.status),
    check(
      'shops_status_chk',
      sql`${t.status} in ('provisioning','pending','trial','active','suspended','archived')`
    ),
    check('shops_sync_state_chk', sql`${t.syncState} in ('ok','pending','error')`),
  ]
);

export const invoiceSeq = pgSequence('invoice_seq');

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    invoiceNo: text('invoice_no').notNull().unique(),
    shopId: uuid('shop_id')
      .notNull()
      .references(() => shops.id),
    amountPaisa: bigint('amount_paisa', { mode: 'number' }).notNull(),
    method: text('method').notNull(),
    reference: text('reference'),
    periodFrom: date('period_from', { mode: 'string' }).notNull(),
    periodTo: date('period_to', { mode: 'string' }).notNull(),
    notes: text('notes'),
    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => adminUsers.id),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidReason: text('void_reason'),
    voidedBy: uuid('voided_by').references(() => adminUsers.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('payments_amount_paisa_chk', sql`${t.amountPaisa} > 0`),
    check(
      'payments_method_chk',
      sql`${t.method} in ('cash','jazzcash','easypaisa','bank','raast','other')`
    ),
    check('payments_period_chk', sql`${t.periodTo} > ${t.periodFrom}`),
    uniqueIndex('payments_reference_uniq')
      .on(t.method, t.reference)
      .where(sql`${t.voidedAt} is null`),
    index('payments_shop_created_idx').on(t.shopId, desc(t.createdAt)),
  ]
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    actor: text('actor').notNull().default('admin'),
    adminId: uuid('admin_id').references(() => adminUsers.id),
    action: text('action').notNull(),
    shopId: uuid('shop_id').references(() => shops.id),
    details: jsonb('details').$type<Record<string, unknown> | null>(),
    ip: inet('ip'),
    requestId: uuid('request_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('audit_logs_actor_chk', sql`${t.actor} in ('admin','system')`),
    index('audit_logs_created_idx').on(desc(t.createdAt)),
    index('audit_logs_shop_idx').on(t.shopId),
  ]
);
