import crypto from 'node:crypto';
import { adminSessions, adminUsers, createDbClient, type RenderForgeDb } from '@renderforge/db';
import type { AppInstance } from '../../src/app.js';
import type { AppEnv } from '../../src/env.js';
import { encryptSecret } from '../../src/lib/crypto.js';
import { hashPassword } from '../../src/modules/auth/passwords.js';
import { generateSessionToken, hashSessionToken } from '../../src/modules/auth/session.js';
import { generateTotpSecret } from '../../src/modules/auth/totp.js';

export const TEST_APP_DB_URL =
  process.env.TEST_DATABASE_URL ||
  'postgres://rf_app:rf_app_dev@127.0.0.1:5432/renderforge_test';

export const TEST_ADMIN_TRUNCATE_URL =
  process.env.TEST_MIGRATOR_DATABASE_URL ||
  'postgres://rf_migrator:rf_migrator_dev@127.0.0.1:5432/renderforge_test';

export const TEST_PANEL_ORIGIN = 'http://localhost:5173';
export const TEST_COOKIE_NAME = 'rf_session';

export function makeTestEnv(overrides: Partial<AppEnv> = {}): AppEnv {
  return {
    NODE_ENV: 'test',
    PORT: 4100,
    LOG_LEVEL: 'silent',
    DATABASE_URL: TEST_APP_DB_URL,
    DATABASE_SSL: 'false',
    RF_ENC_KEY: crypto.randomBytes(32).toString('base64'),
    PANEL_ORIGIN: TEST_PANEL_ORIGIN,
    TRUST_PROXY: false,
    SESSION_COOKIE_NAME: TEST_COOKIE_NAME,
    ...overrides,
  };
}

export async function truncateTestTables(): Promise<void> {
  const { sql } = createDbClient(TEST_ADMIN_TRUNCATE_URL, { max: 1 });
  try {
    await sql`TRUNCATE TABLE audit_logs, payments, shops, plans, admin_sessions, admin_recovery_codes, admin_users RESTART IDENTITY CASCADE`;
    await sql`ALTER SEQUENCE invoice_seq RESTART WITH 1`;
  } finally {
    await sql.end();
  }
}

export function createTestAppDb(): { db: RenderForgeDb; close: () => Promise<void> } {
  const { db, sql } = createDbClient(TEST_APP_DB_URL, { max: 5 });
  return {
    db,
    close: async () => {
      await sql.end();
    },
  };
}

export async function seedVerifiedSession(
  app: AppInstance,
  opts: { email?: string; totpAgeMs?: number } = {}
): Promise<{ adminId: string; email: string; cookie: string; totpSecret: string }> {
  const email = opts.email ?? `admin-${crypto.randomBytes(4).toString('hex')}@renderforge.pk`;
  const totpSecret = generateTotpSecret();
  const [admin] = await app.db
    .insert(adminUsers)
    .values({
      email,
      passwordHash: await hashPassword('Super-Strong-Admin-Password-2026!'),
      totpSecretEnc: encryptSecret(totpSecret, app.env.RF_ENC_KEY),
      isActive: true,
    })
    .returning({ id: adminUsers.id });

  const now = new Date();
  const totpVerifiedAt = new Date(now.getTime() - (opts.totpAgeMs ?? 0));
  const token = generateSessionToken();

  await app.db.insert(adminSessions).values({
    tokenHash: hashSessionToken(token),
    adminId: admin!.id,
    totpVerifiedAt,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + 60 * 60_000),
    ip: '127.0.0.1',
    userAgent: 'vitest',
  });

  return { adminId: admin!.id, email, cookie: token, totpSecret };
}
