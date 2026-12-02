import { decodeHTML } from 'entities';

/**
 * Normalises one listing field of a source answer.
 * Gives the text of a present field, or `null` if the field is not a present field.
 * Uppercase and lowercase letters do not change.
 */
export function normaliseText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  // `\s` includes the no-break space, which `&nbsp;` becomes.
  const text = decodeHTML(value).replace(/\s+/g, ' ').trim();
  return text === '' ? null : text;
}

/**
 * Compares two normalised titles, taglines or descriptions.
 * A difference in uppercase and lowercase only is not a difference (R4.12).
 */
export function textsEqual(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
