const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The age limit of the retention (R7.2, R11.9). A row whose time is earlier than this limit is
 * more than `retentionDays` days before `now`, so the retention job removes it.
 */
export function retentionLimit(now: Date, retentionDays: number): Date {
  return new Date(now.getTime() - retentionDays * DAY_MS);
}
