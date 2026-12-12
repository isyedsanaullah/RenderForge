import type { ProductShopStatus } from '../../products/types.js';

const CNIC_DASHED_REGEX = /^\d{5}-\d{7}-\d$/;
const CNIC_PLAIN_REGEX = /^\d{13}$/;

export function normalizeCnic(raw: string): { normalized: string; last4: string } {
  const trimmed = raw.trim();
  let digits: string;

  if (CNIC_DASHED_REGEX.test(trimmed)) {
    digits = trimmed.replaceAll('-', '');
  } else if (CNIC_PLAIN_REGEX.test(trimmed)) {
    digits = trimmed;
  } else {
    throw new Error('CNIC must match XXXXX-XXXXXXX-X or 13 digits');
  }

  return {
    normalized: `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`,
    last4: digits.slice(-4),
  };
}

export function maskCnicFromLast4(last4: string | null): string | null {
  if (!last4) return null;
  const lastDigit = last4.slice(-1);
  return `*****-*******-${lastDigit}`;
}

export function normalizePkPhone(raw: string): string {
  const cleaned = raw.replace(/[\s()-]/g, '');
  if (/^03\d{9}$/.test(cleaned)) {
    return `92${cleaned.slice(1)}`;
  }
  if (/^\+923\d{9}$/.test(cleaned)) {
    return cleaned.slice(1);
  }
  if (/^923\d{9}$/.test(cleaned)) {
    return cleaned;
  }
  throw new Error('Phone must be a valid Pakistan mobile number (03XXXXXXXXX or +923XXXXXXXXX)');
}

export function mapStatusToProduct(
  panelStatus: 'trial' | 'pending' | 'active' | 'suspended' | 'archived'
): ProductShopStatus {
  if (panelStatus === 'trial') return 'active';
  return panelStatus;
}
