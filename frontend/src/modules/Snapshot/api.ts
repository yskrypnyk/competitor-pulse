import { z } from 'zod';

import { getJson } from '../../shared/api/httpClient';
import { pollStatusSchema } from '../Competitor';

/** The error of a `FAILED` snapshot (R3.2). */
const pollErrorSchema = z.enum(['TIMEOUT', 'NETWORK', 'HTTP_ERROR', 'INVALID_BODY']);

/** The state of the summary of a snapshot (R6). */
const summaryStatusSchema = z.enum(['NOT_NEEDED', 'PENDING', 'READY', 'FAILED', 'CAP_REACHED']);

/** The error of the last attempt of a `FAILED` summary (R6.12). */
const summaryErrorSchema = z.enum(['TIMEOUT', 'ERROR', 'INVALID_RESPONSE']);
export type SummaryError = z.infer<typeof summaryErrorSchema>;

/**
 * One entry of a change list (R5.3). A `price` entry uses the price text of R4.8. An
 * `availability` entry uses `LISTED` and `NOT_LISTED`.
 */
const changeEntrySchema = z.object({
  field: z.enum(['title', 'tagline', 'price', 'description', 'availability']),
  from: z.string(),
  to: z.string(),
});
export type ChangeEntry = z.infer<typeof changeEntrySchema>;

/**
 * The fields of the `Snapshot` object (R8.5) that the frontend shows. Other fields of the
 * answer, for example `priceDetail`, are removed by the parser.
 */
const snapshotSchema = z.object({
  id: z.string(),
  fetchedAt: z.string(),
  status: pollStatusSchema,
  error: pollErrorSchema.nullable(),
  title: z.string().nullable(),
  tagline: z.string().nullable(),
  /** The price text of R4.8, or `null`. */
  price: z.string().nullable(),
  description: z.string().nullable(),
  /** R5.5. */
  firstListing: z.boolean(),
  changes: z.array(changeEntrySchema),
  summary: z.string().nullable(),
  summaryStatus: summaryStatusSchema,
  summaryError: summaryErrorSchema.nullable(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

/**
 * `GET /api/competitors/:id/snapshots` (R8.5, R8.6). The answer is newest first and has only
 * snapshots whose `fetchedAt` is earlier than `before`, if `before` is set.
 */
export function listSnapshots(
  competitorId: string,
  limit: number,
  before: string | undefined,
): Promise<Snapshot[]> {
  return getJson(
    `/api/competitors/${encodeURIComponent(competitorId)}/snapshots`,
    z.array(snapshotSchema),
    { limit, before },
  );
}
