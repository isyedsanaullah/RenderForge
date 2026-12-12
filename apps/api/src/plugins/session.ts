import type { FastifyInstance } from 'fastify';
import { adminSessions, adminUsers, eq } from '@renderforge/db';
import {
  hashSessionToken,
  LAST_SEEN_THROTTLE_MS,
  SESSION_IDLE_MS,
} from '../modules/auth/session.js';

export interface AdminPrincipal {
  id: string;
  email: string;
  totpLastStep: number | null;
}

export interface AdminSessionContext {
  tokenHash: string;
  adminId: string;
  totpVerifiedAt: Date | null;
  lastSeenAt: Date;
  expiresAt: Date;
}

declare module 'fastify' {
  interface FastifyRequest {
    admin?: AdminPrincipal;
    adminSession?: AdminSessionContext;
  }
}

export function registerSessionPlugin(app: FastifyInstance): void {
  app.decorateRequest('admin', undefined);
  app.decorateRequest('adminSession', undefined);

  app.addHook('onRequest', async (req) => {
    const rawToken = req.cookies?.[app.env.SESSION_COOKIE_NAME];
    if (!rawToken) return;

    const tokenHash = hashSessionToken(rawToken);
    const rows = await app.db
      .select({
        session: adminSessions,
        user: {
          id: adminUsers.id,
          email: adminUsers.email,
          isActive: adminUsers.isActive,
          totpLastStep: adminUsers.totpLastStep,
        },
      })
      .from(adminSessions)
      .innerJoin(adminUsers, eq(adminSessions.adminId, adminUsers.id))
      .where(eq(adminSessions.tokenHash, tokenHash))
      .limit(1);

    const row = rows[0];
    if (!row) return;

    const { session, user } = row;
    const now = new Date();
    const nowMs = now.getTime();

    if (session.revokedAt !== null) return;
    if (!user.isActive) return;
    if (session.expiresAt.getTime() <= nowMs) return;

    if (
      session.totpVerifiedAt !== null &&
      nowMs - session.lastSeenAt.getTime() > SESSION_IDLE_MS
    ) {
      return;
    }

    let effectiveLastSeen = session.lastSeenAt;
    if (
      session.totpVerifiedAt !== null &&
      nowMs - session.lastSeenAt.getTime() >= LAST_SEEN_THROTTLE_MS
    ) {
      await app.db
        .update(adminSessions)
        .set({ lastSeenAt: now })
        .where(eq(adminSessions.tokenHash, tokenHash));
      effectiveLastSeen = now;
    }

    req.admin = {
      id: user.id,
      email: user.email,
      totpLastStep: user.totpLastStep,
    };

    req.adminSession = {
      tokenHash: session.tokenHash,
      adminId: session.adminId,
      totpVerifiedAt: session.totpVerifiedAt,
      lastSeenAt: effectiveLastSeen,
      expiresAt: session.expiresAt,
    };
  });
}
