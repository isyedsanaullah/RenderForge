import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminUsers, auditLogs, desc, eq } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { encryptSecret } from '../src/lib/crypto.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import { hashPassword } from '../src/modules/auth/passwords.js';
import { SESSION_IDLE_MS } from '../src/modules/auth/session.js';
import { generateCurrentTotp, generateTotpSecret } from '../src/modules/auth/totp.js';
import {
  makeTestEnv,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PANEL_DIST_DIR = path.resolve(__dirname, '../../panel/dist');

function getPgErrorText(err: unknown): string {
  if (!err || typeof err !== 'object') return String(err);
  const msg = 'message' in err ? String(err.message) : '';
  const causeMsg =
    'cause' in err && err.cause && typeof err.cause === 'object' && 'message' in err.cause
      ? String(err.cause.message)
      : '';
  return `${msg} ${causeMsg}`;
}

describe('Phase 3 Exit Gate (renderforge_test)', () => {
  const env = makeTestEnv();
  const adminEmail = 'gate-admin@renderforge.pk';
  const adminPassword = 'Gate-Test-Password-2026!';
  let totpSecret = '';
  let app: AppInstance;

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({
      env,
      panelDistDir: PANEL_DIST_DIR,
      slowdownBaseMs: 0,
    });
  });

  afterAll(async () => {
    vi.useRealTimers();
    await truncateTestTables();
    await app.close();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces 2FA, TOTP anti-replay, idle expiry, Origin checks, audit immutability, and same-origin UI serving', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const t0 = new Date('2026-12-12T15:00:00.000Z');
    vi.setSystemTime(t0);

    totpSecret = generateTotpSecret();
    await app.db.insert(adminUsers).values({
      email: adminEmail,
      passwordHash: await hashPassword(adminPassword),
      totpSecretEnc: encryptSecret(totpSecret, env.RF_ENC_KEY),
      isActive: true,
    });

    // 1. Non-GET without Origin or with wrong Origin returns 403 FORBIDDEN_ORIGIN
    const missingOrigin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: adminEmail, password: adminPassword },
    });
    expect(missingOrigin.statusCode).toBe(403);
    expect(missingOrigin.json().error.code).toBe('FORBIDDEN_ORIGIN');

    const wrongOrigin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: 'https://attacker.example' },
      payload: { email: adminEmail, password: adminPassword },
    });
    expect(wrongOrigin.statusCode).toBe(403);
    expect(wrongOrigin.json().error.code).toBe('FORBIDDEN_ORIGIN');

    // 2. Failed login writes auth.login.failed audit row
    const failedLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: 'Wrong-Password-1234!' },
    });
    expect(failedLogin.statusCode).toBe(401);

    // 3. Valid password yields pending 2FA session -> rejected on protected routes
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    expect(loginRes.statusCode).toBe(200);
    const pendingToken = loginRes.cookies.find((c) => c.name === TEST_COOKIE_NAME)!.value;

    for (const route of ['/api/auth/me', '/api/audit']) {
      const pendingRes = await app.inject({
        method: 'GET',
        url: route,
        cookies: { [TEST_COOKIE_NAME]: pendingToken },
      });
      expect(pendingRes.statusCode).toBe(403);
      expect(pendingRes.json().error.code).toBe('TOTP_REQUIRED');
    }

    // 4. Wrong TOTP rejected; valid TOTP succeeds; immediate replay rejected
    const badTotp = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pendingToken },
      payload: { code: '000000' },
    });
    expect(badTotp.statusCode).toBe(401);

    const code = generateCurrentTotp(totpSecret, t0.getTime());
    const okTotp = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pendingToken },
      payload: { code },
    });
    expect(okTotp.statusCode).toBe(200);
    const verifiedToken = okTotp.cookies.find((c) => c.name === TEST_COOKIE_NAME)!.value;

    const login2 = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    const pending2 = login2.cookies.find((c) => c.name === TEST_COOKIE_NAME)!.value;
    const replay = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pending2 },
      payload: { code },
    });
    expect(replay.statusCode).toBe(401);

    // 5. Verified session accesses /api/audit & sees login.failed + totp.failed + login.success
    const auditRes = await app.inject({
      method: 'GET',
      url: '/api/audit',
      cookies: { [TEST_COOKIE_NAME]: verifiedToken },
    });
    expect(auditRes.statusCode).toBe(200);
    const actions = (auditRes.json().items as Array<{ action: string }>).map((r) => r.action);
    expect(actions).toContain(AUDIT_ACTIONS.AUTH_LOGIN_FAILED);
    expect(actions).toContain(AUDIT_ACTIONS.AUTH_TOTP_FAILED);
    expect(actions).toContain(AUDIT_ACTIONS.AUTH_LOGIN_SUCCESS);

    // 6. rf_app role cannot UPDATE or DELETE audit_logs
    const [latestAudit] = await app.db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .orderBy(desc(auditLogs.id))
      .limit(1);

    let updateErrText = '';
    try {
      await app.db
        .update(auditLogs)
        .set({ action: 'tampered.action' })
        .where(eq(auditLogs.id, latestAudit!.id));
    } catch (err) {
      updateErrText = getPgErrorText(err);
    }
    expect(updateErrText).toMatch(/permission denied for table audit_logs/i);

    let deleteErrText = '';
    try {
      await app.db.delete(auditLogs).where(eq(auditLogs.id, latestAudit!.id));
    } catch (err) {
      deleteErrText = getPgErrorText(err);
    }
    expect(deleteErrText).toMatch(/permission denied for table audit_logs/i);

    // 7. Idle session expiry > 30 min rejected (401)
    vi.setSystemTime(new Date(t0.getTime() + SESSION_IDLE_MS + 1000));
    const expiredMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: verifiedToken },
    });
    expect(expiredMe.statusCode).toBe(401);

    // 8. Same-origin UI serving returns HTML for SPA routes and JSON 404 for unknown /api/* routes
    const rootRes = await app.inject({ method: 'GET', url: '/' });
    expect(rootRes.statusCode).toBe(200);
    expect(rootRes.headers['content-type']).toMatch(/text\/html/i);
    expect(rootRes.body).toContain('RenderForge Super Admin');

    const spaRes = await app.inject({ method: 'GET', url: '/shops' });
    expect(spaRes.statusCode).toBe(200);
    expect(spaRes.headers['content-type']).toMatch(/text\/html/i);

    const api404 = await app.inject({ method: 'GET', url: '/api/does-not-exist' });
    expect(api404.statusCode).toBe(404);
    expect(api404.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });
});
