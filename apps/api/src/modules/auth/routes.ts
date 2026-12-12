import { z } from 'zod';
import { adminRecoveryCodes, adminSessions, adminUsers, and, eq, isNull } from '@renderforge/db';
import type { AppInstance } from '../../app.js';
import { decryptSecret } from '../../lib/crypto.js';
import { AppError } from '../../lib/errors.js';
import { AUDIT_ACTIONS } from '../audit/schema.js';
import { recordAudit } from '../audit/service.js';
import { verifyPassword, verifyRecoveryCode } from './passwords.js';
import {
  clearSessionCookie,
  createPendingSession,
  promoteToVerifiedSession,
  requireAdmin,
  requirePendingSession,
  revokeAllAdminSessions,
  revokeSessionByHash,
  setSessionCookie,
} from './session.js';
import { LoginSlowdownTracker } from './slowdown.js';
import { verifyTotpWithReplayCheck } from './totp.js';

const loginBodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const totpBodySchema = z
  .object({
    code: z.string().min(1).optional(),
    recoveryCode: z.string().min(1).optional(),
  })
  .refine((v) => Boolean(v.code || v.recoveryCode), {
    message: 'Either code or recoveryCode is required',
  });

const reauthBodySchema = z.object({
  code: z.string().min(1),
});

const AUTH_RATE_LIMIT = {
  max: 20,
  timeWindow: '15 minutes',
};

export interface AuthRouteDeps {
  slowdown: LoginSlowdownTracker;
}

export function registerAuthRoutes(app: AppInstance, deps: AuthRouteDeps): void {
  const { slowdown } = deps;

  app.post(
    '/api/auth/login',
    {
      config: {
        rateLimit: AUTH_RATE_LIMIT,
      },
      schema: {
        body: loginBodySchema,
      },
    },
    async (req, reply) => {
      const email = req.body.email.trim().toLowerCase();
      const slowdownKey = `${req.ip ?? 'unknown'}:${email}`;
      await slowdown.waitIfDelayed(slowdownKey);

      const rows = await app.db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.email, email))
        .limit(1);

      const user = rows[0];
      if (!user || !user.isActive) {
        slowdown.recordFailure(slowdownKey);
        await recordAudit(app.db, {
          actor: 'admin',
          action: AUDIT_ACTIONS.AUTH_LOGIN_FAILED,
          details: { email, reason: !user ? 'unknown_email' : 'inactive' },
          ip: req.ip ?? null,
          requestId: req.id,
        });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      const ok = await verifyPassword(user.passwordHash, req.body.password);
      if (!ok) {
        slowdown.recordFailure(slowdownKey);
        await recordAudit(app.db, {
          actor: 'admin',
          adminId: user.id,
          action: AUDIT_ACTIONS.AUTH_LOGIN_FAILED,
          details: { email, reason: 'bad_password' },
          ip: req.ip ?? null,
          requestId: req.id,
        });
        throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
      }

      slowdown.reset(slowdownKey);
      const pending = await createPendingSession(app.db, {
        adminId: user.id,
        ip: req.ip ?? null,
        userAgent: req.headers['user-agent'] ?? null,
      });

      setSessionCookie(reply, app.env, pending.token, pending.expiresAt);
      return reply.code(200).send({
        ok: true,
        totpRequired: true,
        expiresAt: pending.expiresAt.toISOString(),
      });
    }
  );

  app.post(
    '/api/auth/totp',
    {
      config: {
        rateLimit: AUTH_RATE_LIMIT,
      },
      schema: {
        body: totpBodySchema,
      },
    },
    async (req, reply) => {
      requirePendingSession(req);
      const admin = req.admin!;
      const pendingSession = req.adminSession!;
      const slowdownKey = `${req.ip ?? 'unknown'}:${admin.email}`;
      await slowdown.waitIfDelayed(slowdownKey);

      const users = await app.db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.id, admin.id))
        .limit(1);
      const user = users[0];
      if (!user || !user.isActive) {
        slowdown.recordFailure(slowdownKey);
        throw new AppError(401, 'UNAUTHORIZED', 'Account unavailable');
      }

      const now = new Date();
      let authenticated = false;

      if (req.body.code) {
        if (!user.totpSecretEnc) {
          throw new AppError(400, 'TOTP_NOT_CONFIGURED', '2FA secret is not configured');
        }
        const secret = decryptSecret(user.totpSecretEnc, app.env.RF_ENC_KEY);
        const totpResult = verifyTotpWithReplayCheck({
          secret,
          token: req.body.code,
          lastStep: user.totpLastStep,
          nowMs: now.getTime(),
        });
        if (totpResult.valid && totpResult.matchedStep !== undefined) {
          await app.db
            .update(adminUsers)
            .set({ totpLastStep: totpResult.matchedStep })
            .where(eq(adminUsers.id, user.id));
          authenticated = true;
        }
      } else if (req.body.recoveryCode) {
        const unusedCodes = await app.db
          .select()
          .from(adminRecoveryCodes)
          .where(and(eq(adminRecoveryCodes.adminId, user.id), isNull(adminRecoveryCodes.usedAt)));

        for (const rec of unusedCodes) {
          if (await verifyRecoveryCode(rec.codeHash, req.body.recoveryCode)) {
            await app.db
              .update(adminRecoveryCodes)
              .set({ usedAt: now })
              .where(eq(adminRecoveryCodes.id, rec.id));
            authenticated = true;
            break;
          }
        }
      }

      if (!authenticated) {
        slowdown.recordFailure(slowdownKey);
        await recordAudit(app.db, {
          actor: 'admin',
          adminId: user.id,
          action: AUDIT_ACTIONS.AUTH_TOTP_FAILED,
          details: { method: req.body.code ? 'totp' : 'recovery_code' },
          ip: req.ip ?? null,
          requestId: req.id,
        });
        throw new AppError(401, 'INVALID_TOTP', 'Invalid authentication code');
      }

      slowdown.reset(slowdownKey);
      const promoted = await promoteToVerifiedSession(app.db, {
        oldTokenHash: pendingSession.tokenHash,
        adminId: user.id,
        ip: req.ip ?? null,
        userAgent: req.headers['user-agent'] ?? null,
        now,
      });

      await recordAudit(app.db, {
        actor: 'admin',
        adminId: user.id,
        action: AUDIT_ACTIONS.AUTH_LOGIN_SUCCESS,
        details: { method: req.body.code ? 'totp' : 'recovery_code' },
        ip: req.ip ?? null,
        requestId: req.id,
      });

      setSessionCookie(reply, app.env, promoted.token, promoted.expiresAt);
      return reply.code(200).send({
        ok: true,
        admin: { id: user.id, email: user.email },
        expiresAt: promoted.expiresAt.toISOString(),
      });
    }
  );

  app.post(
    '/api/auth/reauth',
    {
      schema: {
        body: reauthBodySchema,
      },
    },
    async (req, reply) => {
      requireAdmin(req);
      const admin = req.admin!;
      const session = req.adminSession!;

      const users = await app.db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.id, admin.id))
        .limit(1);
      const user = users[0];
      if (!user || !user.totpSecretEnc) {
        throw new AppError(400, 'TOTP_NOT_CONFIGURED', '2FA secret is not configured');
      }

      const now = new Date();
      const secret = decryptSecret(user.totpSecretEnc, app.env.RF_ENC_KEY);
      const totpResult = verifyTotpWithReplayCheck({
        secret,
        token: req.body.code,
        lastStep: user.totpLastStep,
        nowMs: now.getTime(),
      });

      if (!totpResult.valid || totpResult.matchedStep === undefined) {
        throw new AppError(401, 'INVALID_TOTP', 'Invalid authentication code');
      }

      await app.db
        .update(adminUsers)
        .set({ totpLastStep: totpResult.matchedStep })
        .where(eq(adminUsers.id, user.id));

      await app.db
        .update(adminSessions)
        .set({ totpVerifiedAt: now, lastSeenAt: now })
        .where(eq(adminSessions.tokenHash, session.tokenHash));

      return reply.code(200).send({
        ok: true,
        totpVerifiedAt: now.toISOString(),
      });
    }
  );

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.adminSession) {
      await revokeSessionByHash(app.db, req.adminSession.tokenHash);
      await recordAudit(app.db, {
        actor: 'admin',
        adminId: req.admin?.id ?? null,
        action: AUDIT_ACTIONS.AUTH_LOGOUT,
        details: { scope: 'single' },
        ip: req.ip ?? null,
        requestId: req.id,
      });
    }
    clearSessionCookie(reply, app.env);
    return reply.code(200).send({ ok: true });
  });

  app.post('/api/auth/logout-all', async (req, reply) => {
    requireAdmin(req);
    await revokeAllAdminSessions(app.db, req.admin!.id);
    await recordAudit(app.db, {
      actor: 'admin',
      adminId: req.admin!.id,
      action: AUDIT_ACTIONS.AUTH_LOGOUT,
      details: { scope: 'all' },
      ip: req.ip ?? null,
      requestId: req.id,
    });
    clearSessionCookie(reply, app.env);
    return reply.code(200).send({ ok: true });
  });

  app.get('/api/auth/me', async (req, reply) => {
    requireAdmin(req);
    return reply.code(200).send({
      admin: {
        id: req.admin!.id,
        email: req.admin!.email,
      },
      totpVerifiedAt: req.adminSession!.totpVerifiedAt!.toISOString(),
      expiresAt: req.adminSession!.expiresAt.toISOString(),
    });
  });
}
