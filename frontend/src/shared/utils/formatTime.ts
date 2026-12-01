/**
 * Shows an ISO 8601 time of the API in UTC, to the second, for example
 * `2026-09-10 12:00:00 UTC`. A text that is not a time stays as it is.
 */
export function formatTime(isoTime: string): string {
  const time = new Date(isoTime);
  if (Number.isNaN(time.getTime())) {
    return isoTime;
  }
  return `${time.toISOString().slice(0, 19).replace('T', ' ')} UTC`;
}
