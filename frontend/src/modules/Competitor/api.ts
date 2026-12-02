import { z } from 'zod';

import { deleteRequest, getJson, postJson } from '../../shared/api/httpClient';

const COMPETITORS_PATH = '/api/competitors';

export const pollStatusSchema = z.enum(['OK', 'INCOMPLETE', 'NOT_LISTED', 'FAILED']);
export type PollStatus = z.infer<typeof pollStatusSchema>;

/** Other fields of the answer are removed by the parser. */
const competitorSchema = z.object({
  id: z.string(),
  lastPolledAt: z.string().nullable(),
  lastStatus: pollStatusSchema.nullable(),
  changedInLast24h: z.boolean(),
});
export type Competitor = z.infer<typeof competitorSchema>;

const addCompetitorResultSchema = z.object({ id: z.string() });
export type AddCompetitorResult = z.infer<typeof addCompetitorResultSchema>;

export function listCompetitors(): Promise<Competitor[]> {
  return getJson(COMPETITORS_PATH, z.array(competitorSchema));
}

/** The backend removes the whitespace at the ends. */
export function addCompetitor(id: string): Promise<AddCompetitorResult> {
  return postJson(COMPETITORS_PATH, { id }, addCompetitorResultSchema);
}

export function removeCompetitor(id: string): Promise<void> {
  return deleteRequest(`${COMPETITORS_PATH}/${encodeURIComponent(id)}`);
}
