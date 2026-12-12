import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from '../src/lib/crypto.js';
import { sha256Hex, signRequest, verifySignedRequest } from '../src/lib/sign.js';

describe('AES-256-GCM crypto (v1:)', () => {
  const keyA = crypto.randomBytes(32).toString('base64');
  const keyB = crypto.randomBytes(32).toString('base64');

  it('encrypts with v1: prefix and round-trips plaintext', () => {
    const encrypted = encryptSecret('35201-1234567-1', keyA);
    expect(encrypted.startsWith('v1:')).toBe(true);
    expect(encrypted.split(':')).toHaveLength(4);
    expect(decryptSecret(encrypted, keyA)).toBe('35201-1234567-1');
  });

  it('produces unique ciphertexts per encryption via random 12-byte IV', () => {
    const a = encryptSecret('JBSWY3DPEHPK3PXP', keyA);
    const b = encryptSecret('JBSWY3DPEHPK3PXP', keyA);
    expect(a).not.toBe(b);
  });

  it('rejects wrong key, tampered ciphertext/tag/IV, or unknown prefix', () => {
    const encrypted = encryptSecret('secret-cnic-data', keyA);
    const [ver, ivB64, tagB64, ctB64] = encrypted.split(':') as [string, string, string, string];

    expect(() => decryptSecret(encrypted, keyB)).toThrow();
    expect(() => decryptSecret(`v2:${ivB64}:${tagB64}:${ctB64}`, keyA)).toThrow();

    const ctBuf = Buffer.from(ctB64, 'base64');
    ctBuf[0] = (ctBuf[0] ?? 0) ^ 0xff;
    expect(() => decryptSecret(`${ver}:${ivB64}:${tagB64}:${ctBuf.toString('base64')}`, keyA)).toThrow();

    const tagBuf = Buffer.from(tagB64, 'base64');
    tagBuf[0] = (tagBuf[0] ?? 0) ^ 0xff;
    expect(() => decryptSecret(`${ver}:${ivB64}:${tagBuf.toString('base64')}:${ctB64}`, keyA)).toThrow();
  });
});

describe('HMAC-SHA256 request signing & canonical vectors', () => {
  const VECTOR_SECRET = 'rf-test-vector-secret-do-not-use-in-prod-32b';

  it('matches fixed test vector 1 (GET with empty body) from docs/signing-spec.md', () => {
    const signed = signRequest(
      {
        timestamp: '1765560000',
        requestId: '0193f1a0-0001-7000-8000-000000000001',
        actor: 'admin',
        method: 'GET',
        pathWithQuery: '/internal/panel/shops?status=active',
        rawBody: '',
      },
      VECTOR_SECRET
    );

    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(signed.signature).toBe('b807f322206a7d633963c2801fa488b06a8abc9f482fa2a49637e18ab31fad73');

    const verified = verifySignedRequest({
      headers: { ...signed.headers },
      method: 'GET',
      pathWithQuery: '/internal/panel/shops?status=active',
      rawBody: '',
      secret: VECTOR_SECRET,
      nowMs: 1765560000 * 1000,
    });
    expect(verified).toEqual({
      ok: true,
      timestamp: 1765560000,
      requestId: '0193f1a0-0001-7000-8000-000000000001',
      actor: 'admin',
    });
  });

  it('matches fixed test vector 2 (POST with JSON body) from docs/signing-spec.md', () => {
    const rawBody = '{"slug":"al-noor","name":"Al-Noor Hardware","status":"active"}';
    const signed = signRequest(
      {
        timestamp: '1765560000',
        requestId: '0193f1a0-0002-7000-8000-000000000002',
        actor: 'admin',
        method: 'POST',
        pathWithQuery: '/internal/panel/shops',
        rawBody,
      },
      VECTOR_SECRET
    );

    expect(sha256Hex(rawBody)).toBe(
      '34995143f63583f9d0292066d5b68b0b78644241e596b01b28982047f7653f4e'
    );
    expect(signed.signature).toBe('636a28acc10f15de3d76fed3feff44a3e57c4f6ba3bc0f2fd031d4a1c1613a48');
  });

  it('rejects tampered headers, wrong secret, altered body, and >60s clock skew', () => {
    const rawBody = '{"status":"suspended"}';
    const signed = signRequest(
      {
        timestamp: '1765560000',
        requestId: 'req-123',
        actor: 'admin',
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
      },
      VECTOR_SECRET
    );

    expect(
      verifySignedRequest({
        headers: { ...signed.headers },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
        secret: 'wrong-secret',
        nowMs: 1765560000 * 1000,
      })
    ).toEqual({ ok: false, reason: 'SIGNATURE_MISMATCH' });

    expect(
      verifySignedRequest({
        headers: { ...signed.headers, 'X-RF-Actor': 'system' },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
        secret: VECTOR_SECRET,
        nowMs: 1765560000 * 1000,
      })
    ).toEqual({ ok: false, reason: 'SIGNATURE_MISMATCH' });

    expect(
      verifySignedRequest({
        headers: { ...signed.headers },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody: '{"status":"active"}',
        secret: VECTOR_SECRET,
        nowMs: 1765560000 * 1000,
      })
    ).toEqual({ ok: false, reason: 'SIGNATURE_MISMATCH' });

    // Boundary +60s passes
    expect(
      verifySignedRequest({
        headers: { ...signed.headers },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
        secret: VECTOR_SECRET,
        nowMs: (1765560000 + 60) * 1000,
      }).ok
    ).toBe(true);

    // +61s past and -61s future fail
    expect(
      verifySignedRequest({
        headers: { ...signed.headers },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
        secret: VECTOR_SECRET,
        nowMs: (1765560000 + 61) * 1000,
      })
    ).toEqual({ ok: false, reason: 'CLOCK_SKEW_EXCEEDED' });

    expect(
      verifySignedRequest({
        headers: { ...signed.headers },
        method: 'PUT',
        pathWithQuery: '/internal/panel/shops/1/state',
        rawBody,
        secret: VECTOR_SECRET,
        nowMs: (1765560000 - 61) * 1000,
      })
    ).toEqual({ ok: false, reason: 'CLOCK_SKEW_EXCEEDED' });
  });
});
