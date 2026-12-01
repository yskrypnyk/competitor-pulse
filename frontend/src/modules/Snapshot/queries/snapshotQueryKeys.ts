import { competitorQueryKeys } from '../../Competitor';

export const snapshotQueryKeys = {
  /** The snapshots in the timeline view of one competitor. */
  timeline: (competitorId: string) =>
    [...competitorQueryKeys.detail(competitorId), 'snapshots'] as const,
};
