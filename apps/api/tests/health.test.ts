import crypto from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { loadEnv, type AppEnv } from '../src/env.js';

function makeValidRawEnv(): Record<string, string> {
  return {
    NODE_ENV: 'test',
    PORT: '4100',
    DATABASE_URL: 'postgres://rf_app:rf_app_dev@127.0.0.1:5432/renderforge_test',
    RF_ENC_KEY: crypto.randomBytes(32).toString('base64'),
    PANEL_ORIGIN: 'http://localhost:5173',
    TRUST_PROXY: 'false',
    SESSION_COOKIE_NAME: 'rf_session',
  };
}

describe('env validation and API health', () => {
  let appToClose: Awaited<ReturnType<typeof buildApp>> | undefined;

  afterAll(async () => {
    await appToClose?.close();
  });

  it('throws when RF_ENC_KEY is missing or wrong length', () => {
    const missing = makeValidRawEnv();
    delete missing.RF_ENC_KEY;
    expect(() => loadEnv(missing)).toThrow();

    const short = makeValidRawEnv();
    short.RF_ENC_KEY = Buffer.from('too-short').toString('base64');
    expect(() => loadEnv(short)).toThrow();
  });

  it('GET /api/health returns 200 { ok: true } without PRODUCT_PRINTQ_URL', async () => {
    const env: AppEnv = loadEnv(makeValidRawEnv());
    expect(env.PRODUCT_PRINTQ_URL).toBeUndefined();

    const app = await buildApp({ env });
    appToClose = app;

    const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json()).toEqual({ ok: true });

    const missingApiRes = await app.inject({ method: 'GET', url: '/api/does-not-exist' });
    expect(missingApiRes.statusCode).toBe(404);
    expect(missingApiRes.json()).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });
});
