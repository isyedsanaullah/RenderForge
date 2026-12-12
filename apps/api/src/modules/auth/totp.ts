import { generateSecret, generateSync, generateURI, verifySync } from 'otplib';

export interface TotpVerificationResult {
  valid: boolean;
  matchedStep?: number;
}

export function generateTotpSecret(): string {
  return generateSecret();
}

export function buildTotpUri(email: string, secret: string): string {
  return generateURI({
    issuer: 'RenderForge',
    label: email,
    secret,
  });
}

export function generateCurrentTotp(secret: string, nowMs: number = Date.now()): string {
  return generateSync({
    secret,
    epoch: Math.floor(nowMs / 1000),
  });
}

export function verifyTotpWithReplayCheck(input: {
  secret: string;
  token: string;
  lastStep: number | null;
  nowMs?: number;
}): TotpVerificationResult {
  const clean = input.token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) {
    return { valid: false };
  }

  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const result = verifySync({
    secret: input.secret,
    token: clean,
    epoch: nowSec,
    epochTolerance: 30,
  });

  if (!result.valid) {
    return { valid: false };
  }

  const rawStep =
    'timeStep' in result && typeof result.timeStep === 'number'
      ? result.timeStep
      : Math.floor(nowSec / 30) + (result.delta ?? 0);
  const step = Number(rawStep);
  if (!Number.isFinite(step)) {
    return { valid: false };
  }

  if (input.lastStep !== null && step <= input.lastStep) {
    return { valid: false };
  }

  return { valid: true, matchedStep: step };
}
