import type { Snapshot } from '../types/Snapshot';
import type { TimelineData } from '../types/TimelineData';

/**
 * Adds a page of older snapshots after the snapshots of the view (R9.8). A snapshot that is
 * already in the view is not added again. A page with fewer than `pageSize` snapshots is the
 * last page.
 */
export function appendOlderSnapshots(
  view: TimelineData,
  page: readonly Snapshot[],
  pageSize: number,
): TimelineData {
  const idsInView = new Set(view.snapshots.map((snapshot) => snapshot.id));
  return {
    snapshots: [...view.snapshots, ...page.filter((snapshot) => !idsInView.has(snapshot.id))],
    hasOlder: page.length >= pageSize,
  };
}
