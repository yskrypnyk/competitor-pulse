const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * R8.2: `true` if the last change is less than 24 hours before `now`.
 * `lastChangedAt` is `null` if the competitor has no change.
 */
export function changedInLast24Hours(lastChangedAt: Date | null, now: Date): boolean {
  return lastChangedAt !== null && now.getTime() - lastChangedAt.getTime() < TWENTY_FOUR_HOURS_MS;
}
