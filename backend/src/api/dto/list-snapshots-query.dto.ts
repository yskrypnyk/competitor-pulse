import { BadRequestException } from '@nestjs/common';

/** The validated query parameters of the snapshots request (R8.6). */
export interface ListSnapshotsQuery {
  readonly limit: number;
  /** `null` if the request has no `before`. */
  readonly before: Date | null;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

/**
 * An ISO 8601 date and time with a time zone, for example `2026-09-10T12:00:00.000Z` or
 * `2026-09-10T14:00:00+02:00`. The API sends its times in this form, so the frontend can send
 * a `fetchedAt` value back with no change.
 */
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;

function parseLimit(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_LIMIT;
  }
  if (typeof value === 'string' && /^\d{1,3}$/.test(value)) {
    const limit = Number(value);
    if (limit >= 1 && limit <= MAX_LIMIT) {
      return limit;
    }
  }
  throw new BadRequestException(`The limit is not valid. It is an integer from 1 to ${MAX_LIMIT}.`);
}

function parseBefore(value: unknown): Date | null {
  if (value === undefined) {
    return null;
  }
  if (typeof value === 'string' && ISO_TIME.test(value)) {
    const before = new Date(value);
    // A date such as 30 February has the correct form and is not a time.
    if (!Number.isNaN(before.getTime()) && sameCalendarDay(value, before)) {
      return before;
    }
  }
  throw new BadRequestException('The before value is not valid. It is an ISO 8601 time.');
}

/** `Date` accepts `2026-02-30` and gives 2 March. This refuses such a text. */
function sameCalendarDay(text: string, time: Date): boolean {
  const day = Number(text.slice(8, 10));
  const offsetMatch = /([+-])(\d{2}):(\d{2})$/.exec(text);
  const offsetMinutes =
    offsetMatch === null
      ? 0
      : (offsetMatch[1] === '-' ? -1 : 1) * (Number(offsetMatch[2]) * 60 + Number(offsetMatch[3]));
  const local = new Date(time.getTime() + offsetMinutes * 60_000);
  return local.getUTCDate() === day;
}

/**
 * Reads `limit` and `before` from the query of the snapshots request (R8.6).
 * A value that is not valid gives `400` (R8.7). A parameter that comes two times is not valid.
 */
export function parseListSnapshotsQuery(query: Record<string, unknown>): ListSnapshotsQuery {
  return { limit: parseLimit(query.limit), before: parseBefore(query.before) };
}
