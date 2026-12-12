import { and, auditLogs, desc, eq, gte, lt, lte, type RenderForgeDb } from '@renderforge/db';
import type { AuditAction, AuditActor, AuditQuery } from './schema.js';

export interface InsertAuditEntry {
  actor: AuditActor;
  adminId?: string | null;
  action: AuditAction;
  shopId?: string | null;
  details?: Record<string, unknown> | null;
  ip?: string | null;
  requestId?: string | null;
}

export interface AuditLogRow {
  id: number;
  actor: string;
  adminId: string | null;
  action: string;
  shopId: string | null;
  details: Record<string, unknown> | null;
  ip: string | null;
  requestId: string | null;
  createdAt: Date;
}

export type AuditDb = Pick<RenderForgeDb, 'insert'>;

export async function insertAuditLog(db: AuditDb, entry: InsertAuditEntry): Promise<void> {
  await db.insert(auditLogs).values({
    actor: entry.actor,
    adminId: entry.adminId ?? null,
    action: entry.action,
    shopId: entry.shopId ?? null,
    details: entry.details ?? null,
    ip: entry.ip ?? null,
    requestId: entry.requestId ?? null,
  });
}

export async function queryAuditLogs(
  db: RenderForgeDb,
  query: AuditQuery
): Promise<{ items: AuditLogRow[]; nextCursor: number | null }> {
  const conditions = [];

  if (query.action) {
    conditions.push(eq(auditLogs.action, query.action));
  }
  if (query.shopId) {
    conditions.push(eq(auditLogs.shopId, query.shopId));
  }
  if (query.actor) {
    conditions.push(eq(auditLogs.actor, query.actor));
  }
  if (query.from) {
    const fromDate = new Date(query.from);
    if (!Number.isNaN(fromDate.getTime())) {
      conditions.push(gte(auditLogs.createdAt, fromDate));
    }
  }
  if (query.to) {
    const toDate = new Date(query.to);
    if (!Number.isNaN(toDate.getTime())) {
      conditions.push(lte(auditLogs.createdAt, toDate));
    }
  }
  if (query.cursor !== undefined) {
    conditions.push(lt(auditLogs.id, query.cursor));
  }

  const rows = await db
    .select()
    .from(auditLogs)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(auditLogs.id))
    .limit(query.limit + 1);

  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;
  const last = items[items.length - 1];
  const nextCursor = hasMore && last ? last.id : null;

  return { items, nextCursor };
}
