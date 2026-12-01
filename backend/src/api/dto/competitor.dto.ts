import type { CompetitorState, PollStatus } from '../../domain/enums';
import type { CompetitorOverview } from '../../domain/value-objects/competitor-overview.value-object';

/** The `Competitor` object of the API (R8.1). All times are ISO 8601 in UTC. */
export interface CompetitorResponse {
  /** The id that the user sent. The internal identity is not in the API. */
  readonly id: string;
  readonly state: CompetitorState;
  readonly createdAt: string;
  readonly lastPolledAt: string | null;
  readonly lastStatus: PollStatus | null;
  readonly lastChangedAt: string | null;
  readonly changedInLast24h: boolean;
}

export function toCompetitorResponse(overview: CompetitorOverview): CompetitorResponse {
  const { competitor } = overview;
  return {
    id: competitor.publicId,
    state: competitor.state,
    createdAt: competitor.createdAt.toISOString(),
    lastPolledAt: competitor.lastPolledAt?.toISOString() ?? null,
    lastStatus: competitor.lastStatus,
    lastChangedAt: competitor.lastChangedAt?.toISOString() ?? null,
    changedInLast24h: overview.changedInLast24h,
  };
}
