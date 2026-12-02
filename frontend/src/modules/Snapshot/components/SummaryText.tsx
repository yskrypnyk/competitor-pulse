import type { ReactElement } from 'react';

import type { Snapshot } from '../api';
import { summaryText } from '../utils/summaryText';

/** The summary text of a snapshot. */
export function SummaryText({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  return <p>{summaryText(snapshot)}</p>;
}
