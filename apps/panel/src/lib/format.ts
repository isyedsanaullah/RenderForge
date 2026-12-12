export function formatPkr(paisa: number): string {
  const rupees = paisa / 100;
  const hasDecimals = paisa % 100 !== 0;
  return `PKR ${rupees.toLocaleString('en-PK', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function rupeesToPaisa(rupees: string | number): number {
  const numeric = typeof rupees === 'string' ? Number(rupees.trim()) : rupees;
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return Math.round(numeric * 100);
}

export function slugifyShopName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function getPktTodayClient(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysYyyyMmDd(base: string, days: number): string {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

export function addCyclePeriodEnd(fromDate: string, cycle: 'monthly' | 'yearly'): string {
  const [y, m, d] = fromDate.split('-').map(Number);
  const targetYear = cycle === 'yearly' ? y! + 1 : y!;
  const targetMonthIndex = cycle === 'monthly' ? m! : m! - 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clamped = Math.min(d!, maxDay);
  const end = new Date(Date.UTC(targetYear, targetMonthIndex, clamped - 1));
  return end.toISOString().slice(0, 10);
}

export function buildWhatsAppReminderUrl(
  phone: string,
  shopName: string,
  paidUntil: string | null
): string {
  const expiryText = paidUntil ? ` (due date: ${paidUntil})` : '';
  const text = `Assalam-o-Alaikum! Reminder from RenderForge regarding your subscription for "${shopName}"${expiryText}. Please share payment confirmation to keep your shop active.`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

export function buildWelcomeMessage(input: {
  companyName: string;
  loginUrl: string;
  ownerEmail: string;
  temporaryPassword: string;
}): string {
  return [
    `Assalam-o-Alaikum! Your RenderForge account for "${input.companyName}" is ready.`,
    `Login URL: ${input.loginUrl}`,
    `Email: ${input.ownerEmail}`,
    `Temporary Password: ${input.temporaryPassword}`,
    `Please sign in and update your password immediately.`,
  ].join('\n');
}
