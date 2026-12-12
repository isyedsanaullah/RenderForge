import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { adminSessions, and, eq, isNull, type RenderForgeDb } from '@renderforge/db';
import type { AppEnv } from '../../env.js';
import { AppError } from '../../lib/errors.js';

export const PENDING_TOTP_TTL_MS = 5 * 60_000;
export const SESSION_IDLE_MS = 30 * 60_000;
export const SESSION_MAX_MS = 12 * 60 * 60_000;
export const LAST_SEEN_THROTTLE_MS = 60_000;

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function isCookieSecure(env: AppEnv): boolean {
  return env.SESSION_COOKIE_NAME.startsWith('__Host-') || env.NODE_ENV === 'production';
}

export function setSessionCookie(
  reply: FastifyReply,
  env: AppEnv,
  token: string,
  expiresAt: Date
): void {
  reply.setCookie(env.SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    secure: isCookieSecure(env),
    expires: expiresAt,
  });
}

export function clearSessionCookie(reply: FastifyReply, env: AppEnv): void {
  reply.clearCookie(env.SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    secure: isCookieSecure(env),
  });
}

export async function createPendingSession(
  db: RenderForgeDb,
  params: { adminId: string; ip: string | null; userAgent: string | null; now?: Date }
): Promise<{ token: string; tokenHash: string; expiresAt: Date }> {
  const now = params.now ?? new Date();
  const expiresAt = new Date(now.getTime() + PENDING_TOTP_TTL_MS);
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);

  await db.insert(adminSessions).values({
    tokenHash,
    adminId: params.adminId,
    totpVerifiedAt: null,
    lastSeenAt: now,
    expiresAt,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return { token, tokenHash, expiresAt };
}

export async function promoteToVerifiedSession(
  db: RenderForgeDb,
  params: {
    oldTokenHash: string;
    adminId: string;
    ip: string | null;
    userAgent: string | null;
    now?: Date;
  }
): Promise<{ token: string; tokenHash: string; expiresAt: Date; totpVerifiedAt: Date }> {
  const now = params.now ?? new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_MS);
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);

  await db.delete(adminSessions).where(eq(adminSessions.tokenHash, params.oldTokenHash));

  await db.insert(adminSessions).values({
    tokenHash,
    adminId: params.adminId,
    totpVerifiedAt: now,
    lastSeenAt: now,
    expiresAt,
    ip: params.ip,
    userAgent: params.userAgent,
  });

  return { token, tokenHash, expiresAt, totpVerifiedAt: now };
}

export async function revokeSessionByHash(
  db: RenderForgeDb,
  tokenHash: string,
  now: Date = new Date()
): Promise<void> {
  await db
    .update(adminSessions)
    .set({ revokedAt: now })
    .where(and(eq(adminSessions.tokenHash, tokenHash), isNull(adminSessions.revokedAt)));
}

export async function revokeAllAdminSessions(
  db: RenderForgeDb,
  adminId: string,
  now: Date = new Date()
): Promise<void> {
  await db
    .update(adminSessions)
    .set({ revokedAt: now })
    .where(and(eq(adminSessions.adminId, adminId), isNull(adminSessions.revokedAt)));
}

export function requirePendingSession(req: FastifyRequest): void {
  if (!req.admin || !req.adminSession) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
}

export function requireAdmin(req: FastifyRequest): void {
  if (!req.admin || !req.adminSession) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  if (!req.adminSession.totpVerifiedAt) {
    throw new AppError(403, 'TOTP_REQUIRED', 'Two-factor authentication required');
  }
}

export function requireFreshTotp(maxAgeMs: number = 5 * 60_000) {
  return async (req: FastifyRequest): Promise<void> => {
    requireAdmin(req);
    const verifiedAt = req.adminSession?.totpVerifiedAt;
    if (!verifiedAt || Date.now() - verifiedAt.getTime() > maxAgeMs) {
      throw new AppError(403, 'TOTP_REQUIRED', 'Fresh 2FA confirmation required');
    }
  };
}
