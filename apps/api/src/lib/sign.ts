import crypto from 'node:crypto';

export interface CanonicalInput {
  timestamp: string | number;
  requestId: string;
  actor: string;
  method: string;
  pathWithQuery: string;
  rawBody?: string | Buffer;
}

export interface SignedHeaders {
  'X-RF-Timestamp': string;
  'X-RF-Request-Id': string;
  'X-RF-Actor': string;
  'X-RF-Signature': string;
}

export interface SignedRequestOutput {
  timestamp: string;
  canonical: string;
  signature: string;
  headers: SignedHeaders;
}

export function sha256Hex(rawBody: string | Buffer = ''): string {
  return crypto.createHash('sha256').update(rawBody).digest('hex');
}

export function buildCanonicalString(input: CanonicalInput): string {
  const ts = String(input.timestamp);
  const method = input.method.toUpperCase();
  const bodyHash = sha256Hex(input.rawBody ?? '');
  return `${ts}\n${input.requestId}\n${input.actor}\n${method}\n${input.pathWithQuery}\n${bodyHash}`;
}

export function signRequest(input: CanonicalInput, secret: string): SignedRequestOutput {
  if (!secret) {
    throw new Error('Signing secret is required');
  }
  const timestamp = String(input.timestamp);
  const canonical = buildCanonicalString({ ...input, timestamp });
  const signature = crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');

  return {
    timestamp,
    canonical,
    signature,
    headers: {
      'X-RF-Timestamp': timestamp,
      'X-RF-Request-Id': input.requestId,
      'X-RF-Actor': input.actor,
      'X-RF-Signature': signature,
    },
  };
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string | undefined {
  const target = name.toLowerCase();
  for (const [key, val] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (Array.isArray(val)) return val[0];
      return val;
    }
  }
  return undefined;
}

export interface VerifySignedRequestInput {
  headers: Record<string, string | string[] | undefined>;
  method: string;
  pathWithQuery: string;
  rawBody?: string | Buffer;
  secret: string;
  nowMs?: number;
  maxSkewSeconds?: number;
}

export type VerifyResult =
  | { ok: true; timestamp: number; requestId: string; actor: string }
  | {
      ok: false;
      reason:
        | 'MISSING_HEADERS'
        | 'INVALID_TIMESTAMP'
        | 'CLOCK_SKEW_EXCEEDED'
        | 'INVALID_SIGNATURE_FORMAT'
        | 'SIGNATURE_MISMATCH';
    };

export function verifySignedRequest(input: VerifySignedRequestInput): VerifyResult {
  const timestampRaw = getHeader(input.headers, 'x-rf-timestamp')?.trim();
  const requestId = getHeader(input.headers, 'x-rf-request-id')?.trim();
  const actor = getHeader(input.headers, 'x-rf-actor')?.trim();
  const signature = getHeader(input.headers, 'x-rf-signature')?.trim();

  if (!timestampRaw || !requestId || !actor || !signature) {
    return { ok: false, reason: 'MISSING_HEADERS' };
  }

  if (!/^\d+$/.test(timestampRaw)) {
    return { ok: false, reason: 'INVALID_TIMESTAMP' };
  }

  const timestamp = Number(timestampRaw);
  if (!Number.isSafeInteger(timestamp)) {
    return { ok: false, reason: 'INVALID_TIMESTAMP' };
  }

  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const maxSkew = input.maxSkewSeconds ?? 60;
  if (Math.abs(nowSec - timestamp) > maxSkew) {
    return { ok: false, reason: 'CLOCK_SKEW_EXCEEDED' };
  }

  if (!/^[0-9a-f]{64}$/i.test(signature)) {
    return { ok: false, reason: 'INVALID_SIGNATURE_FORMAT' };
  }

  const canonical = buildCanonicalString({
    timestamp: timestampRaw,
    requestId,
    actor,
    method: input.method,
    pathWithQuery: input.pathWithQuery,
    rawBody: input.rawBody ?? '',
  });

  const expectedHex = crypto
    .createHmac('sha256', input.secret)
    .update(canonical, 'utf8')
    .digest('hex');

  const actualBuf = Buffer.from(signature.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return { ok: false, reason: 'SIGNATURE_MISMATCH' };
  }

  return { ok: true, timestamp, requestId, actor };
}
