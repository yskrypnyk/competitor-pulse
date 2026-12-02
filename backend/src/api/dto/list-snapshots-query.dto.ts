import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

export interface ListSnapshotsQuery {
  readonly limit: number;
  /** `null` if the request has no `before`. */
  readonly before: Date | null;
}

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const LIMIT_MESSAGE = `The limit is not valid. It is an integer from 1 to ${MAX_LIMIT}.`;
const BEFORE_MESSAGE = 'The before value is not valid. It is an ISO 8601 time.';

/**
 * A parameter that comes two times is an array, so the schema refuses it.
 * `before` has a time zone, for example `2026-09-10T12:00:00.000Z` or `2026-09-10T14:00:00+02:00`.
 * The API sends its times in this form, so the frontend can send a `fetchedAt` value back.
 */
const limitSchema = z
  .string()
  .regex(/^\d+$/)
  .transform(Number)
  .pipe(z.number().int().min(1).max(MAX_LIMIT))
  .optional();
const beforeSchema = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .optional();

/**
 * Reads `limit` and `before` from the query of the snapshots request.
 * A value that is not valid gives `400`.
 */
export function parseListSnapshotsQuery(query: Record<string, unknown>): ListSnapshotsQuery {
  const limit = limitSchema.safeParse(query.limit);
  if (!limit.success) {
    throw new BadRequestException(LIMIT_MESSAGE);
  }
  const before = beforeSchema.safeParse(query.before);
  if (!before.success) {
    throw new BadRequestException(BEFORE_MESSAGE);
  }
  return { limit: limit.data ?? DEFAULT_LIMIT, before: before.data ?? null };
}
