import { deleteRequest, getJson, postJson } from '../../../shared/api/httpClient';
import type { AddCompetitorResult } from '../types/AddCompetitorResult';
import type { Competitor } from '../types/Competitor';
import { parseAddCompetitorResult, parseCompetitorList } from './parseCompetitor';

const COMPETITORS_PATH = '/api/competitors';

export function competitorPath(id: string): string {
  return `${COMPETITORS_PATH}/${encodeURIComponent(id)}`;
}

/** `GET /api/competitors` (R8.1). */
export function listCompetitors(): Promise<Competitor[]> {
  return getJson(COMPETITORS_PATH, parseCompetitorList);
}

/** `POST /api/competitors` (R8.3). The backend removes the whitespace at the ends (R1.2). */
export function addCompetitor(id: string): Promise<AddCompetitorResult> {
  return postJson(COMPETITORS_PATH, { id }, parseAddCompetitorResult);
}

/** `DELETE /api/competitors/:id` (R8.4). */
export function removeCompetitor(id: string): Promise<void> {
  return deleteRequest(competitorPath(id));
}
