import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { adminRecoveryCodes, adminSessions, adminUsers, eq } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { encryptSecret } from '../src/lib/crypto.js';
import {
  generateRecoveryCodes,
  hashPassword,
  hashRecoveryCode,
  validateAdminPassword,
} from '../src/modules/auth/passwords.js';
import { generateCurrentTotp, generateTotpSecret } from '../src/modules/auth/totp.js';
import { SESSION_IDLE_MS } from '../src/modules/auth/session.js';
import {
  makeTestEnv,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

function getCookieValue(res: Awaited<ReturnType<AppInstance['inject']>>): string | undefined {
  return res.cookies.find((c) => c.name === TEST_COOKIE_NAME)?.value;
}

describe('Argon2id + TOTP 2FA server-side session auth', () => {
  const env = makeTestEnv();
  const adminEmail = 'superadmin@renderforge.pk';
  const adminPassword = 'Strong-Test-Password-2026!';
  let totpSecret = '';
  let recoveryCodes: string[] = [];
  let app: AppInstance;

  beforeAll(async () => {
    app = await buildApp({ env });
  });

  afterAll(async () => {
    vi.useRealTimers();
    await truncateTestTables();
    await app.close();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function seedAdmin(): Promise<string> {
    await truncateTestTables();
    totpSecret = generateTotpSecret();
    recoveryCodes = generateRecoveryCodes(3);
    const passwordHash = await hashPassword(adminPassword);
    const totpSecretEnc = encryptSecret(totpSecret, env.RF_ENC_KEY);

    const [created] = await app.db
      .insert(adminUsers)
      .values({
        email: adminEmail,
        passwordHash,
        totpSecretEnc,
        isActive: true,
      })
      .returning({ id: adminUsers.id });

    const adminId = created!.id;
    const hashedCodes = await Promise.all(recoveryCodes.map((c) => hashRecoveryCode(c)));
    await app.db.insert(adminRecoveryCodes).values(
      hashedCodes.map((codeHash) => ({ adminId, codeHash }))
    );

    return adminId;
  }

  it('rejects admin password shorter than 14 chars', () => {
    expect(() => validateAdminPassword('short-13-char')).toThrow();
    expect(() => validateAdminPassword('valid-14-chars')).not.toThrow();
  });

  it(
    'enforces pending 2FA -> TOTP token rotation -> anti-replay -> reauth -> logout-all',
    async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      const t0 = new Date('2026-12-12T10:00:00.000Z');
      vi.setSystemTime(t0);

    const adminId = await seedAdmin();

    // 1. Login with wrong password fails
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: 'WrongPassword-2026!' },
    });
    expect(badLogin.statusCode).toBe(401);

    // 2. Login with valid password issues pending session
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    expect(loginRes.statusCode).toBe(200);
    expect(loginRes.json()).toMatchObject({ ok: true, totpRequired: true });
    const pendingToken = getCookieValue(loginRes);
    expect(pendingToken).toBeTruthy();

    // Pending session must NOT access /api/auth/me
    const pendingMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: pendingToken! },
    });
    expect(pendingMe.statusCode).toBe(403);
    expect(pendingMe.json().error.code).toBe('TOTP_REQUIRED');

    // 3. Submit valid TOTP code -> promotes session & deletes pending token
    const totpCode = generateCurrentTotp(totpSecret, t0.getTime());
    const totpRes = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pendingToken! },
      payload: { code: totpCode },
    });
    expect(totpRes.statusCode).toBe(200);
    const verifiedToken = getCookieValue(totpRes);
    expect(verifiedToken).toBeTruthy();
    expect(verifiedToken).not.toBe(pendingToken);

    // Old pending token is gone
    const oldMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: pendingToken! },
    });
    expect(oldMe.statusCode).toBe(401);

    // New verified token reaches /api/auth/me
    const okMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: verifiedToken! },
    });
    expect(okMe.statusCode).toBe(200);
    expect(okMe.json().admin.email).toBe(adminEmail);

    // 4. Reusing that exact same TOTP code immediately after is rejected (totp_last_step check)
    const login2Res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    const pending2 = getCookieValue(login2Res)!;
    const replayTotpRes = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pending2 },
      payload: { code: totpCode },
    });
    expect(replayTotpRes.statusCode).toBe(401);

    // 5. Advance 60 seconds -> reauth updates totp_verified_at
    const t60 = new Date(t0.getTime() + 60_000);
    vi.setSystemTime(t60);
    const freshTotp = generateCurrentTotp(totpSecret, t60.getTime());
    const reauthRes = await app.inject({
      method: 'POST',
      url: '/api/auth/reauth',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: verifiedToken! },
      payload: { code: freshTotp },
    });
    expect(reauthRes.statusCode).toBe(200);
    expect(reauthRes.json().totpVerifiedAt).toBe(t60.toISOString());

    // 6. Idle expiry > 30 min invalidates session
    vi.setSystemTime(new Date(t60.getTime() + SESSION_IDLE_MS + 1000));
    const idleMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: verifiedToken! },
    });
    expect(idleMe.statusCode).toBe(401);

    // 7. Single-use recovery code works once and cannot be reused; logout-all revokes all sessions
    const tRecovery = new Date('2026-12-12T12:00:00.000Z');
    vi.setSystemTime(tRecovery);
    const login3Res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    const pending3 = getCookieValue(login3Res)!;
    const recRes = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pending3 },
      payload: { recoveryCode: recoveryCodes[0] },
    });
    expect(recRes.statusCode).toBe(200);
    const recSessionToken = getCookieValue(recRes)!;

    // Reusing the same recovery code fails
    const login4Res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: adminEmail, password: adminPassword },
    });
    const pending4 = getCookieValue(login4Res)!;
    const reuseRecRes = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pending4 },
      payload: { recoveryCode: recoveryCodes[0] },
    });
    expect(reuseRecRes.statusCode).toBe(401);

    // logout-all revokes all sessions
    const logoutAllRes = await app.inject({
      method: 'POST',
      url: '/api/auth/logout-all',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: recSessionToken },
    });
    expect(logoutAllRes.statusCode).toBe(200);

    const activeSessions = await app.db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.adminId, adminId));
    expect(activeSessions.every((s) => s.revokedAt !== null)).toBe(true);

    const postLogoutMe = await app.inject({
      method: 'GET',
      url: '/api/auth/me',
      cookies: { [TEST_COOKIE_NAME]: recSessionToken },
    });
    expect(postLogoutMe.statusCode).toBe(401);
    },
    15000
  );
});
