import type { RenderForgeDb } from '@renderforge/db';
import { insertAuditLog } from './repo.js';
import type { AuditAction, AuditActor } from './schema.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RecordAuditInput {
  actor?: AuditActor;
  adminId?: string | null;
  action: AuditAction;
  shopId?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  requestId?: string | null;
}

export async function recordAudit(db: RenderForgeDb, input: RecordAuditInput): Promise<void> {
  const safeRequestId =
    input.requestId && UUID_REGEX.test(input.requestId) ? input.requestId : null;

  await insertAuditLog(db, {
    actor: input.actor ?? 'admin',
    adminId: input.adminId ?? null,
    action: input.action,
    shopId: input.shopId ?? null,
    details: input.details ?? null,
    ip: input.ip || null,
    requestId: safeRequestId,
  });
}
