import type { Competitor, PollStatus } from '../api';

const STATUS_TEXT: Readonly<Record<PollStatus, string>> = {
  OK: 'Listed',
  INCOMPLETE: 'Last poll was incomplete',
  NOT_LISTED: 'Not found at the source',
  FAILED: 'Last poll failed',
};

/** The status text of a competitor in the list view (R9.3). */
export function competitorStatusText(competitor: Pick<Competitor, 'lastStatus'>): string {
  return competitor.lastStatus === null
    ? 'Waiting for the first poll'
    : STATUS_TEXT[competitor.lastStatus];
}
