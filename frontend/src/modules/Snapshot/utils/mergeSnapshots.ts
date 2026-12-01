import type { Snapshot } from '../types/Snapshot';

/**
 * Puts the answer of a refresh request into the view (R9.10a). Both lists are newest first.
 * - A snapshot of the answer replaces the snapshot with the same `id` in the view.
 * - A snapshot of the answer that is not in the view is newer than the view. It goes to the top.
 * - A snapshot of the view that is not in the answer stays (older pages from `Load more`).
 */
export function mergeSnapshots(
  view: readonly Snapshot[],
  fresh: readonly Snapshot[],
): readonly Snapshot[] {
  const freshById = new Map(fresh.map((snapshot) => [snapshot.id, snapshot]));
  const idsInView = new Set(view.map((snapshot) => snapshot.id));
  return [
    ...fresh.filter((snapshot) => !idsInView.has(snapshot.id)),
    ...view.map((snapshot) => freshById.get(snapshot.id) ?? snapshot),
  ];
}
