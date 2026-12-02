import { useId, type ReactElement } from 'react';

import { TimeText } from '../../../shared/components/TimeText';
import type { Snapshot } from '../api';
import { ChangeList } from './ChangeList';
import { SummaryText } from './SummaryText';

/** The text for a listing field that the snapshot does not have. */
const NO_VALUE = 'None';

/** A failed or incomplete poll gets the warning style. The badge always shows the status. */
const STATUS_BADGE: Readonly<Record<Snapshot['status'], string>> = {
  OK: 'badge badge--ok',
  INCOMPLETE: 'badge badge--warn',
  NOT_LISTED: 'badge badge--absent',
  FAILED: 'badge badge--warn',
};

function cardClassName(snapshot: Snapshot): string {
  const classes = ['snapshot'];
  if (snapshot.changed) {
    classes.push('snapshot--changed');
  }
  if (snapshot.status === 'FAILED' || snapshot.status === 'INCOMPLETE') {
    classes.push('snapshot--problem');
  }
  return classes.join(' ');
}

/**
 * One snapshot in the timeline view: the time and status, the summary or the reason for no
 * summary, the change list, and the four listing fields.
 */
export function SnapshotCard({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  const headingId = useId();
  return (
    <article className={cardClassName(snapshot)} aria-labelledby={headingId}>
      <div className="snapshot-header">
        <h2 id={headingId}>
          <TimeText value={snapshot.fetchedAt} />
        </h2>
        <span className={STATUS_BADGE[snapshot.status]}>
          <span className="visually-hidden">Status: </span>
          {snapshot.status}
        </span>
        {snapshot.changed && <span className="badge badge--changed">Changed</span>}
      </div>
      <h3>Summary</h3>
      <SummaryText snapshot={snapshot} />
      <h3>Changes</h3>
      <ChangeList changes={snapshot.changes} />
      <h3>Listing</h3>
      <dl className="fields">
        <dt>Title</dt>
        <dd>{snapshot.title ?? NO_VALUE}</dd>
        <dt>Tagline</dt>
        <dd>{snapshot.tagline ?? NO_VALUE}</dd>
        <dt>Price</dt>
        <dd>{snapshot.price ?? NO_VALUE}</dd>
        <dt>Description</dt>
        <dd>{snapshot.description ?? NO_VALUE}</dd>
      </dl>
    </article>
  );
}
