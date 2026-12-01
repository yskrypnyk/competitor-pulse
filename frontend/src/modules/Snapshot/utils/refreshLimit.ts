import { REFRESH_LIMIT_MAX, REFRESH_LIMIT_MIN } from '../constants/snapshotPaging';

/**
 * The `limit` of the refresh request of the timeline: the number of snapshots in the view,
 * with a minimum of 50 and a maximum of 200 (R9.10). Thus a view with more than 200 snapshots
 * does not refresh the snapshots after the first 200 (R9.10b).
 */
export function refreshLimit(snapshotsInView: number): number {
  return Math.min(REFRESH_LIMIT_MAX, Math.max(REFRESH_LIMIT_MIN, snapshotsInView));
}
