import { describe, expect, it } from 'vitest';

import { parseSnapshotList } from '../api/parseSnapshot';
import { snapshotRange } from '../../../test/snapshotSeries';
import { appendOlderSnapshots } from './appendOlderSnapshots';

const ids = (data: { snapshots: readonly { id: string }[] }): string[] =>
  data.snapshots.map((snapshot) => snapshot.id);

describe('appendOlderSnapshots (R9.8)', () => {
  it('adds the page after the snapshots of the view', () => {
    const view = { snapshots: parseSnapshotList(snapshotRange(6, 5)), hasOlder: true };

    const result = appendOlderSnapshots(view, parseSnapshotList(snapshotRange(4, 3)), 2);

    expect(ids(result)).toEqual(['s6', 's5', 's4', 's3']);
    expect(result.hasOlder).toBe(true);
  });

  it('does not add a snapshot that is already in the view', () => {
    const view = { snapshots: parseSnapshotList(snapshotRange(6, 5)), hasOlder: true };

    const result = appendOlderSnapshots(view, parseSnapshotList(snapshotRange(5, 4)), 2);

    expect(ids(result)).toEqual(['s6', 's5', 's4']);
  });

  it('records that no older snapshot exists when the page is not full', () => {
    const view = { snapshots: parseSnapshotList(snapshotRange(6, 5)), hasOlder: true };

    const result = appendOlderSnapshots(view, parseSnapshotList(snapshotRange(4, 4)), 2);

    expect(result.hasOlder).toBe(false);
  });
});
