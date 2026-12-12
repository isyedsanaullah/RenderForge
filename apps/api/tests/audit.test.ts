import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUsers } from '@renderforge/db';
import { buildApp, type AppInstance } from '../src/app.js';
import { encryptSecret } from '../src/lib/crypto.js';
import { AUDIT_ACTIONS } from '../src/modules/audit/schema.js';
import { hashPassword } from '../src/modules/auth/passwords.js';
import { generateCurrentTotp, generateTotpSecret } from '../src/modules/auth/totp.js';
import {
  makeTestEnv,
  TEST_COOKIE_NAME,
  TEST_PANEL_ORIGIN,
  truncateTestTables,
} from './helpers/test-db.js';

describe('Immutable Audit module & GET /api/audit', () => {
  const env = makeTestEnv();
  const email = 'audit-admin@renderforge.pk';
  const password = 'Audit-Test-Password-2026!';
  let totpSecret = '';
  let app: AppInstance;

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({ env, slowdownBaseMs: 0 });
    totpSecret = generateTotpSecret();
    await app.db.insert(adminUsers).values({
      email,
      passwordHash: await hashPassword(password),
      totpSecretEnc: encryptSecret(totpSecret, env.RF_ENC_KEY),
      isActive: true,
    });
  });

  afterAll(async () => {
    await truncateTestTables();
    await app.close();
  });

  it('rejects unauthenticated GET /api/audit and logs auth events with keyset pagination', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/api/audit' });
    expect(unauth.statusCode).toBe(401);

    // 1. Trigger failed login
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email, password: 'wrong-password' },
    });
    expect(badLogin.statusCode).toBe(401);

    // 2. Login cleanly -> pending session
    const okLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email, password },
    });
    expect(okLogin.statusCode).toBe(200);
    const pendingCookie = okLogin.cookies.find((c) => c.name === TEST_COOKIE_NAME)!.value;

    // 3. Failed TOTP
    const badTotp = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pendingCookie },
      payload: { code: '000000' },
    });
    expect(badTotp.statusCode).toBe(401);

    // 4. Valid TOTP -> login success
    const validTotp = generateCurrentTotp(totpSecret);
    const okTotp = await app.inject({
      method: 'POST',
      url: '/api/auth/totp',
      headers: { origin: TEST_PANEL_ORIGIN },
      cookies: { [TEST_COOKIE_NAME]: pendingCookie },
      payload: { code: validTotp },
    });
    expect(okTotp.statusCode).toBe(200);
    const sessionCookie = okTotp.cookies.find((c) => c.name === TEST_COOKIE_NAME)!.value;

    // Query all audit logs with page size 2 -> verify cursor pagination
    const page1 = await app.inject({
      method: 'GET',
      url: '/api/audit?limit=2',
      cookies: { [TEST_COOKIE_NAME]: sessionCookie },
    });
    expect(page1.statusCode).toBe(200);
    const p1Body = page1.json() as {
      items: Array<{ id: number; action: string }>;
      nextCursor: number | null;
    };
    expect(p1Body.items).toHaveLength(2);
    expect(p1Body.nextCursor).toBeTypeOf('number');

    const page2 = await app.inject({
      method: 'GET',
      url: `/api/audit?limit=2&cursor=${p1Body.nextCursor}`,
      cookies: { [TEST_COOKIE_NAME]: sessionCookie },
    });
    expect(page2.statusCode).toBe(200);
    const p2Body = page2.json() as {
      items: Array<{ id: number; action: string }>;
      nextCursor: number | null;
    };
    expect(p2Body.items.length).toBeGreaterThanOrEqual(1);
    const allActions = [...p1Body.items, ...p2Body.items].map((r) => r.action);
    expect(allActions).toEqual([
      AUDIT_ACTIONS.AUTH_LOGIN_SUCCESS,
      AUDIT_ACTIONS.AUTH_TOTP_FAILED,
      AUDIT_ACTIONS.AUTH_LOGIN_FAILED,
    ]);

    // Filter by action
    const filtered = await app.inject({
      method: 'GET',
      url: `/api/audit?action=${AUDIT_ACTIONS.AUTH_TOTP_FAILED}`,
      cookies: { [TEST_COOKIE_NAME]: sessionCookie },
    });
    expect(filtered.statusCode).toBe(200);
    expect(filtered.json().items).toHaveLength(1);
    expect(filtered.json().items[0].action).toBe(AUDIT_ACTIONS.AUTH_TOTP_FAILED);
  });
});
