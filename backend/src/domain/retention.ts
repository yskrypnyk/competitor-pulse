const DAY_MS = 24 * 60 * 60 * 1000;

export function retentionLimit(now: Date, retentionDays: number): Date {
  return new Date(now.getTime() - retentionDays * DAY_MS);
}
