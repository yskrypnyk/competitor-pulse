import type { ReactElement } from 'react';

import type { Snapshot } from '../types/Snapshot';
import { summaryText } from '../utils/summaryText';

/** The summary text of a snapshot (R9.7). */
export function SummaryText({ snapshot }: { readonly snapshot: Snapshot }): ReactElement {
  return <p>{summaryText(snapshot)}</p>;
}
