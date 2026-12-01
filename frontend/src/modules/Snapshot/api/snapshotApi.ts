import { getJson } from '../../../shared/api/httpClient';
import type { Snapshot } from '../types/Snapshot';
import type { SnapshotPageQuery } from '../types/SnapshotPageQuery';
import { parseSnapshotList } from './parseSnapshot';

/** `GET /api/competitors/:id/snapshots` (R8.5, R8.6). The answer is newest first. */
export function listSnapshots(competitorId: string, query: SnapshotPageQuery): Promise<Snapshot[]> {
  return getJson(
    `/api/competitors/${encodeURIComponent(competitorId)}/snapshots`,
    parseSnapshotList,
    { limit: query.limit, before: query.before },
  );
}
