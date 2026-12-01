import { CompetitorState } from '../enums/CompetitorState';
import { PollStatus } from '../enums/PollStatus';
import type { Competitor } from '../types/Competitor';

const ACTIVE_STATUS_TEXT: Readonly<Record<PollStatus, string>> = {
  [PollStatus.OK]: 'Listed',
  [PollStatus.INCOMPLETE]: 'Last poll was incomplete',
  [PollStatus.NOT_LISTED]: 'Not found at the source',
  [PollStatus.FAILED]: 'Last poll failed',
};

/** The status text of a competitor in the list view (R9.3). */
export function competitorStatusText(competitor: Pick<Competitor, 'state' | 'lastStatus'>): string {
  if (competitor.state === CompetitorState.PAUSED) {
    return 'Paused';
  }
  return competitor.lastStatus === null
    ? 'Waiting for the first poll'
    : ACTIVE_STATUS_TEXT[competitor.lastStatus];
}
