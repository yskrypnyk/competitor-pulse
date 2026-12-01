/**
 * Compares two normalised titles, taglines or descriptions (R4.9).
 * A difference in uppercase and lowercase only is not a difference (R4.12).
 */
export function textsEqual(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
