import { PollError, PollStatus, SourceResponseKind } from '../enums';
import { normaliseText } from '../listing/text';
import { parsePrice } from '../listing/parse-price';
import type { PollResult, SourceResponse } from '../value-objects';

const failed = (error: PollError): PollResult => ({ status: PollStatus.FAILED, error });

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Gives the JSON object of a body text, or `null` if the body is not a JSON object. */
function parseJsonObject(body: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(body);
    return isJsonObject(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Gives the poll result of one source response (R3.1, R3.2).
 * It reads only the four listing fields, in any order (R4.1), and normalises each one (R4.2).
 *
 * A `429` answer is not a poll and makes no snapshot (R2.7). The caller handles it before this
 * function, so this function refuses it.
 */
export function classifyResponse(response: SourceResponse): PollResult {
  if (response.kind === SourceResponseKind.TIMEOUT) {
    return failed(PollError.TIMEOUT);
  }
  if (response.kind === SourceResponseKind.NETWORK) {
    return failed(PollError.NETWORK);
  }
  if (response.status === 429) {
    throw new RangeError('A 429 answer is not a poll result (R2.7).');
  }
  if (response.status === 404) {
    return { status: PollStatus.NOT_LISTED };
  }
  if (response.status !== 200) {
    return failed(PollError.HTTP_ERROR);
  }

  const body = parseJsonObject(response.body);
  if (body === null) {
    return failed(PollError.INVALID_BODY);
  }

  const title = normaliseText(body.title);
  const tagline = normaliseText(body.tagline);
  const priceText = normaliseText(body.price);
  const description = normaliseText(body.description);
  const price = priceText === null ? null : parsePrice(priceText);

  if (title === null || tagline === null || price === null || description === null) {
    return { status: PollStatus.INCOMPLETE, listing: { title, tagline, price, description } };
  }
  return { status: PollStatus.OK, listing: { title, tagline, price, description } };
}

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
