export function getPktToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function getPktYear(now: Date = new Date()): string {
  return getPktToday(now).slice(0, 4);
}

export function getPktMonthBounds(now: Date = new Date()): { startIso: Date; endIso: Date } {
  const today = getPktToday(now);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));

  const startStr = `${year}-${String(month).padStart(2, '0')}-01T00:00:00+05:00`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const endStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01T00:00:00+05:00`;

  return {
    startIso: new Date(startStr),
    endIso: new Date(endStr),
  };
}

export function addDaysToDate(yyyyMmDd: string, days: number): string {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

export function addCycleToDate(fromYyyyMmDd: string, cycle: 'monthly' | 'yearly'): string {
  const [y, m, d] = fromYyyyMmDd.split('-').map(Number);
  const targetYear = cycle === 'yearly' ? y! + 1 : y!;
  const targetMonthIndex = cycle === 'monthly' ? m! : m! - 1;
  // Clamp to last day of target month if day exceeds month length
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d!, lastDayOfTargetMonth);
  const endTarget = new Date(Date.UTC(targetYear, targetMonthIndex, clampedDay - 1));
  return endTarget.toISOString().slice(0, 10);
}
