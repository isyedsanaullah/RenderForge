import { z } from 'zod';

export const AUDIT_ACTIONS = {
  AUTH_LOGIN_SUCCESS: 'auth.login.success',
  AUTH_LOGIN_FAILED: 'auth.login.failed',
  AUTH_TOTP_FAILED: 'auth.totp.failed',
  AUTH_LOGOUT: 'auth.logout',
  SHOP_CREATE_REQUESTED: 'shop.create.requested',
  SHOP_CREATE_SUCCEEDED: 'shop.create.succeeded',
  SHOP_CREATE_FAILED: 'shop.create.failed',
  SHOP_STATUS_CHANGED: 'shop.status.changed',
  SHOP_PLAN_CHANGED: 'shop.plan.changed',
  SHOP_PASSWORD_RESET: 'shop.password.reset',
  SHOP_CNIC_VIEWED: 'shop.cnic.viewed',
  SHOP_SYNC_RUN: 'shop.sync.run',
  PLAN_CREATED: 'plan.created',
  PLAN_UPDATED: 'plan.updated',
  PAYMENT_RECORDED: 'payment.recorded',
  PAYMENT_VOIDED: 'payment.voided',
  PRODUCT_PUSH_FAILED: 'product.push.failed',
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
export type AuditActor = 'admin' | 'system';

const optionalNonEmpty = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
  z.string().min(1).optional()
);

export const auditQuerySchema = z.object({
  action: optionalNonEmpty,
  shopId: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().uuid().optional()
  ),
  actor: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.enum(['admin', 'system']).optional()
  ),
  from: optionalNonEmpty,
  to: optionalNonEmpty,
  cursor: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export type AuditQuery = z.infer<typeof auditQuerySchema>;
