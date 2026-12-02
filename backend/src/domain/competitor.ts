/** R1.3: the form of a valid id. Uppercase letters are not valid, and the system does not change them. */
const COMPETITOR_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export type CompetitorIdValidation =
  /** `id` is the value without the whitespace at its ends (R1.2). */
  { readonly valid: true; readonly id: string } | { readonly valid: false };

/**
 * Examines the id of an add request (R1.2 to R1.4).
 * The value comes from a request body, so it can be of each JSON type.
 */
export function validateCompetitorId(value: unknown): CompetitorIdValidation {
  if (typeof value !== 'string') {
    return { valid: false };
  }
  const id = value.trim();
  return COMPETITOR_ID_PATTERN.test(id) ? { valid: true, id } : { valid: false };
}

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * R8.2: `true` if the last change is less than 24 hours before `now`.
 * `lastChangedAt` is `null` if the competitor has no change.
 */
export function changedInLast24Hours(lastChangedAt: Date | null, now: Date): boolean {
  return lastChangedAt !== null && now.getTime() - lastChangedAt.getTime() < TWENTY_FOUR_HOURS_MS;
}
