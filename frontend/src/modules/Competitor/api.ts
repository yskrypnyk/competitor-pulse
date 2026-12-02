import { z } from 'zod';

import { deleteRequest, getJson, postJson } from '../../shared/api/httpClient';

const COMPETITORS_PATH = '/api/competitors';

/** The status of a poll and of its snapshot (R3.1). */
export const pollStatusSchema = z.enum(['OK', 'INCOMPLETE', 'NOT_LISTED', 'FAILED']);
export type PollStatus = z.infer<typeof pollStatusSchema>;

/**
 * The fields of the `Competitor` object (R8.1) that the frontend shows. Other fields of the
 * answer are removed by the parser.
 */
const competitorSchema = z.object({
  id: z.string(),
  /** `fetchedAt` of the newest snapshot, or `null`. */
  lastPolledAt: z.string().nullable(),
  /** `status` of the newest snapshot, or `null`. */
  lastStatus: pollStatusSchema.nullable(),
  changedInLast24h: z.boolean(),
});
export type Competitor = z.infer<typeof competitorSchema>;

const addCompetitorResultSchema = z.object({ id: z.string() });
export type AddCompetitorResult = z.infer<typeof addCompetitorResultSchema>;

/** `GET /api/competitors` (R8.1). */
export function listCompetitors(): Promise<Competitor[]> {
  return getJson(COMPETITORS_PATH, z.array(competitorSchema));
}

/** `POST /api/competitors` (R8.3). The backend removes the whitespace at the ends (R1.2). */
export function addCompetitor(id: string): Promise<AddCompetitorResult> {
  return postJson(COMPETITORS_PATH, { id }, addCompetitorResultSchema);
}

/** `DELETE /api/competitors/:id` (R8.4). */
export function removeCompetitor(id: string): Promise<void> {
  return deleteRequest(`${COMPETITORS_PATH}/${encodeURIComponent(id)}`);
}
