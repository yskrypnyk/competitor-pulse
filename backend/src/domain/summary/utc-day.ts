const DAY_MS = 24 * 60 * 60 * 1000;

/** The UTC day of `time`: its start, and the start of the next day (R6.10). */
export function utcDay(time: Date): { readonly start: Date; readonly end: Date } {
  const start = Math.floor(time.getTime() / DAY_MS) * DAY_MS;
  return { start: new Date(start), end: new Date(start + DAY_MS) };
}
