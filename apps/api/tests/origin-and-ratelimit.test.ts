import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp, type AppInstance } from '../src/app.js';
import { LoginSlowdownTracker, MAX_SLOWDOWN_DELAY_MS } from '../src/modules/auth/slowdown.js';
import { makeTestEnv, TEST_PANEL_ORIGIN, truncateTestTables } from './helpers/test-db.js';

describe('Origin check & progressive login slowdown', () => {
  let app: AppInstance;

  beforeAll(async () => {
    await truncateTestTables();
    app = await buildApp({
      env: makeTestEnv(),
      slowdownBaseMs: 0, // exercise rate limit cleanly without sleeping during 21 requests
    });
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects mutating non-cron requests without matching Origin with 403 FORBIDDEN_ORIGIN', async () => {
    const noOrigin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'a@b.com', password: 'x' },
    });
    expect(noOrigin.statusCode).toBe(403);
    expect(noOrigin.json().error.code).toBe('FORBIDDEN_ORIGIN');

    const badOrigin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: 'https://evil.example' },
      payload: { email: 'a@b.com', password: 'x' },
    });
    expect(badOrigin.statusCode).toBe(403);
    expect(badOrigin.json().error.code).toBe('FORBIDDEN_ORIGIN');
  });

  it('exempts /api/cron/* from Origin check', async () => {
    const cronRes = await app.inject({
      method: 'POST',
      url: '/api/cron/auto-suspend',
    });
    expect(cronRes.statusCode).not.toBe(403);
    expect(cronRes.statusCode).toBe(404);
  });

  it('applies exponential backoff capped at 10s per ip+email and resets on success', () => {
    const tracker = new LoginSlowdownTracker(500);
    const key = '127.0.0.1:admin@renderforge.pk';

    expect(tracker.getDelayMs(key)).toBe(0);
    expect(tracker.recordFailure(key)).toBe(500);
    expect(tracker.recordFailure(key)).toBe(1000);
    expect(tracker.recordFailure(key)).toBe(2000);
    expect(tracker.recordFailure(key)).toBe(4000);
    expect(tracker.recordFailure(key)).toBe(8000);
    expect(tracker.recordFailure(key)).toBe(MAX_SLOWDOWN_DELAY_MS);
    expect(tracker.recordFailure(key)).toBe(MAX_SLOWDOWN_DELAY_MS);

    tracker.reset(key);
    expect(tracker.getDelayMs(key)).toBe(0);
  });

  it('returns 429 after 20 requests in 15 minutes on /api/auth/login', async () => {
    for (let i = 0; i < 20; i += 1) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: { origin: TEST_PANEL_ORIGIN },
        payload: { email: 'missing@renderforge.pk', password: 'wrong-password-123' },
      });
      expect(res.statusCode).toBe(401);
    }

    const throttled = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      headers: { origin: TEST_PANEL_ORIGIN },
      payload: { email: 'missing@renderforge.pk', password: 'wrong-password-123' },
    });
    expect(throttled.statusCode).toBe(429);
    expect(throttled.json().error.code).toBe('RATE_LIMITED');
  });
});
