import { z } from 'zod';

import { getJson } from '../../shared/api/httpClient';
import { pollStatusSchema } from '../Competitor';

const pollErrorSchema = z.enum(['TIMEOUT', 'NETWORK', 'HTTP_ERROR', 'INVALID_BODY']);

/** The state of the summary of a snapshot. */
const summaryStatusSchema = z.enum(['NOT_NEEDED', 'PENDING', 'READY', 'FAILED', 'CAP_REACHED']);

/** The error of the last attempt of a `FAILED` summary. */
const summaryErrorSchema = z.enum(['TIMEOUT', 'ERROR', 'INVALID_RESPONSE']);
export type SummaryError = z.infer<typeof summaryErrorSchema>;

/**
 * One entry of a change list. A `price` entry uses the price text of R4.8. An
 * `availability` entry uses `LISTED` and `NOT_LISTED`.
 */
const changeEntrySchema = z.object({
  field: z.enum(['title', 'tagline', 'price', 'description', 'availability']),
  from: z.string(),
  to: z.string(),
});
export type ChangeEntry = z.infer<typeof changeEntrySchema>;

/**
 * The fields of the `Snapshot` object that the frontend shows. Other fields of the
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
  changed: z.boolean(),
  firstListing: z.boolean(),
  changes: z.array(changeEntrySchema),
  summary: z.string().nullable(),
  summaryStatus: summaryStatusSchema,
  summaryError: summaryErrorSchema.nullable(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

/**
 * `GET /api/competitors/:id/snapshots`. The answer is newest first and has only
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

/** The net change of one field in the last 24 hours. */
const fieldChangeSchema = changeEntrySchema.extend({ changeCount: z.number().int() });

/** The changes of one competitor in the last 24 hours, one entry for each field. */
const recentChangesSchema = z.object({
  changeCount: z.number().int(),
  lastChangedAt: z.string().nullable(),
  fields: z.array(fieldChangeSchema),
});
export type RecentChanges = z.infer<typeof recentChangesSchema>;

/** `GET /api/competitors/:id/recent-changes`. */
export function getRecentChanges(competitorId: string): Promise<RecentChanges> {
  return getJson(
    `/api/competitors/${encodeURIComponent(competitorId)}/recent-changes`,
    recentChangesSchema,
  );
}
