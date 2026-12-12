export const MAX_SLOWDOWN_DELAY_MS = 10_000;
const ENTRY_TTL_MS = 15 * 60_000;

interface FailureRecord {
  failures: number;
  updatedAt: number;
}

export class LoginSlowdownTracker {
  private readonly records = new Map<string, FailureRecord>();
  private readonly baseDelayMs: number;

  constructor(baseDelayMs = 500) {
    this.baseDelayMs = baseDelayMs;
  }

  public getDelayMs(key: string, nowMs: number = Date.now()): number {
    const rec = this.records.get(key);
    if (!rec) return 0;
    if (nowMs - rec.updatedAt > ENTRY_TTL_MS) {
      this.records.delete(key);
      return 0;
    }
    if (rec.failures <= 0) return 0;
    return Math.min(this.baseDelayMs * 2 ** (rec.failures - 1), MAX_SLOWDOWN_DELAY_MS);
  }

  public async waitIfDelayed(key: string): Promise<number> {
    const delay = this.getDelayMs(key);
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    return delay;
  }

  public recordFailure(key: string, nowMs: number = Date.now()): number {
    const existing = this.records.get(key);
    const activeCount =
      existing && nowMs - existing.updatedAt <= ENTRY_TTL_MS ? existing.failures : 0;
    const nextCount = activeCount + 1;
    this.records.set(key, { failures: nextCount, updatedAt: nowMs });
    return Math.min(this.baseDelayMs * 2 ** (nextCount - 1), MAX_SLOWDOWN_DELAY_MS);
  }

  public reset(key: string): void {
    this.records.delete(key);
  }
}
