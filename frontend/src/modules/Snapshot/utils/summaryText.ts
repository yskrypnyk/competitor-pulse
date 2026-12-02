import type { Snapshot, SummaryError } from '../api';

export type SummaryTextInput = Pick<
  Snapshot,
  'status' | 'error' | 'firstListing' | 'summary' | 'summaryStatus' | 'summaryError'
>;

const FAILED_SUMMARY_TEXT: Readonly<Record<SummaryError, string>> = {
  TIMEOUT: 'No summary: the AI did not answer in time.',
  ERROR: 'No summary: the AI request failed.',
  INVALID_RESPONSE: 'No summary: the AI answer was not usable.',
};

function notNeededText(snapshot: SummaryTextInput): string {
  if (snapshot.firstListing) {
    return 'No summary: this is the first listing.';
  }
  switch (snapshot.status) {
    case 'OK':
    case 'NOT_LISTED':
      return 'No summary: nothing changed.';
    case 'INCOMPLETE':
      return 'No summary: the source sent an incomplete listing.';
    case 'FAILED':
      // R3.2: a FAILED snapshot always has an error.
      return `No summary: the poll failed (${snapshot.error ?? 'unknown error'}).`;
  }
}

/** The summary text of a snapshot in the timeline view (R9.7). */
export function summaryText(snapshot: SummaryTextInput): string {
  switch (snapshot.summaryStatus) {
    case 'READY':
      // R6.19: a READY snapshot always has a summary.
      return snapshot.summary ?? '';
    case 'PENDING':
      return 'Summary in progress.';
    case 'FAILED':
      // R6.21: a FAILED summary always has an error. ERROR is the general error of R6.12.
      return FAILED_SUMMARY_TEXT[snapshot.summaryError ?? 'ERROR'];
    case 'CAP_REACHED':
      return 'No summary: the daily AI limit was reached.';
    case 'NOT_NEEDED':
      return notNeededText(snapshot);
  }
}
