/** R2.6: the wait time when the `Retry-After` header is missing or is not a positive number. */
const DEFAULT_RETRY_AFTER_MS = 1000;

/**
 * Gives the wait time, in milliseconds, of a `429` answer (R2.5, R2.6).
 * `header` is the value of the `Retry-After` header in seconds, or `null` if the answer has none.
 */
export function retryAfterMs(header: string | null): number {
  const text = header?.trim() ?? '';
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return DEFAULT_RETRY_AFTER_MS;
  }
  const seconds = Number(text);
  return seconds > 0 ? Math.ceil(seconds * 1000) : DEFAULT_RETRY_AFTER_MS;
}
