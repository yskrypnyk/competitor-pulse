import { describe, expect, it } from 'vitest';

import { snapshotNumber, snapshotRange } from '../../../test/snapshotSeries';
import { parseSnapshot, parseSnapshotList } from '../api/parseSnapshot';
import { mergeSnapshots } from './mergeSnapshots';

describe('mergeSnapshots (R9.10a)', () => {
  it('replaces the snapshots that have the same id', () => {
    const view = parseSnapshotList(snapshotRange(3, 1));
    const changed = parseSnapshot(
      snapshotNumber(2, { summary: 'Price dropped.', summaryStatus: 'READY' }),
    );

    const result = mergeSnapshots(view, [changed]);

    expect(result.map((snapshot) => snapshot.id)).toEqual(['s3', 's2', 's1']);
    expect(result[1]).toBe(changed);
  });

  it('adds new snapshots at the top, newest first, with no duplicate', () => {
    const view = parseSnapshotList(snapshotRange(3, 1));

    const result = mergeSnapshots(view, parseSnapshotList(snapshotRange(5, 2)));

    expect(result.map((snapshot) => snapshot.id)).toEqual(['s5', 's4', 's3', 's2', 's1']);
  });

  it('keeps the older snapshots that are not in the answer', () => {
    const view = parseSnapshotList(snapshotRange(4, 1));

    const result = mergeSnapshots(view, parseSnapshotList(snapshotRange(5, 3)));

    expect(result.map((snapshot) => snapshot.id)).toEqual(['s5', 's4', 's3', 's2', 's1']);
  });

  it('gives the answer for an empty view', () => {
    const fresh = parseSnapshotList(snapshotRange(2, 1));

    expect(mergeSnapshots([], fresh)).toEqual(fresh);
  });
});
