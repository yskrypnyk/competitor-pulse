import type { ReactElement } from 'react';

import type { Snapshot } from '../api';
import { summaryText } from '../utils/summaryText';

function summaryClassName(snapshot: Snapshot): string {
  if (snapshot.summaryStatus === 'READY') {
    return 'summary summary--ready';
  }
  return snapshot.summaryStatus === 'FAILED' ? 'summary summary--warning' : 'summary';
}

/** The summary text of a snapshot. A failed summary gets the warning style. */
export function SummaryText({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  return <p className={summaryClassName(snapshot)}>{summaryText(snapshot)}</p>;
}
