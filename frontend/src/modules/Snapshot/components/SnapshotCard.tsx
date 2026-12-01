import { useId, type ReactElement } from 'react';

import { TimeText } from '../../../shared/components/TimeText';
import type { Snapshot } from '../types/Snapshot';
import { ChangeList } from './ChangeList';
import { SummaryText } from './SummaryText';

/** The text for a listing field that the snapshot does not have. */
const NO_VALUE = 'None';

/** One snapshot in the timeline view (R9.6, R9.7). */
export function SnapshotCard({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  const headingId = useId();
  return (
    <article aria-labelledby={headingId}>
      <h2 id={headingId}>
        <TimeText value={snapshot.fetchedAt} />
      </h2>
      <dl>
        <dt>Status</dt>
        <dd>{snapshot.status}</dd>
        <dt>Title</dt>
        <dd>{snapshot.title ?? NO_VALUE}</dd>
        <dt>Tagline</dt>
        <dd>{snapshot.tagline ?? NO_VALUE}</dd>
        <dt>Price</dt>
        <dd>{snapshot.price ?? NO_VALUE}</dd>
        <dt>Description</dt>
        <dd>{snapshot.description ?? NO_VALUE}</dd>
      </dl>
      <h3>Changes</h3>
      <ChangeList changes={snapshot.changes} />
      <h3>Summary</h3>
      <SummaryText snapshot={snapshot} />
    </article>
  );
}
