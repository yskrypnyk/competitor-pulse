import { PollStatus } from '../../Competitor';
import { SummaryError } from '../enums/SummaryError';
import { SummaryStatus } from '../enums/SummaryStatus';
import type { Snapshot } from '../types/Snapshot';

export type SummaryTextInput = Pick<
  Snapshot,
  'status' | 'error' | 'firstListing' | 'summary' | 'summaryStatus' | 'summaryError'
>;

const FAILED_SUMMARY_TEXT: Readonly<Record<SummaryError, string>> = {
  [SummaryError.TIMEOUT]: 'No summary: the AI did not answer in time.',
  [SummaryError.ERROR]: 'No summary: the AI request failed.',
  [SummaryError.INVALID_RESPONSE]: 'No summary: the AI answer was not usable.',
};

function notNeededText(snapshot: SummaryTextInput): string {
  if (snapshot.firstListing) {
    return 'No summary: this is the first listing.';
  }
  switch (snapshot.status) {
    case PollStatus.OK:
    case PollStatus.NOT_LISTED:
      return 'No summary: nothing changed.';
    case PollStatus.INCOMPLETE:
      return 'No summary: the source sent an incomplete listing.';
    case PollStatus.FAILED:
      // R3.2: a FAILED snapshot always has an error.
      return `No summary: the poll failed (${snapshot.error ?? 'unknown error'}).`;
  }
}

/** The summary text of a snapshot in the timeline view (R9.7). */
export function summaryText(snapshot: SummaryTextInput): string {
  switch (snapshot.summaryStatus) {
    case SummaryStatus.READY:
      // R6.19: a READY snapshot always has a summary.
      return snapshot.summary ?? '';
    case SummaryStatus.PENDING:
      return 'Summary in progress.';
    case SummaryStatus.FAILED:
      // R6.21: a FAILED summary always has an error. ERROR is the general error of R6.12.
      return FAILED_SUMMARY_TEXT[snapshot.summaryError ?? SummaryError.ERROR];
    case SummaryStatus.CAP_REACHED:
      return 'Daily AI limit reached. The system writes the summary when calls are available.';
    case SummaryStatus.CAP_EXPIRED:
      return 'No summary: the daily AI limit was reached and the wait time ended.';
    case SummaryStatus.NOT_NEEDED:
      return notNeededText(snapshot);
  }
}
