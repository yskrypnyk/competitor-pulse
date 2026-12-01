import type { CompetitorState } from '../enums/CompetitorState';
import type { PollStatus } from '../enums/PollStatus';

/** The `Competitor` object of the API (R8.1). All times are ISO 8601 in UTC. */
export interface Competitor {
  readonly id: string;
  readonly state: CompetitorState;
  readonly createdAt: string;
  /** `fetchedAt` of the newest snapshot, or `null`. */
  readonly lastPolledAt: string | null;
  /** `status` of the newest snapshot, or `null`. */
  readonly lastStatus: PollStatus | null;
  /** `fetchedAt` of the newest snapshot with `changed: true`, or `null`. */
  readonly lastChangedAt: string | null;
  readonly changedInLast24h: boolean;
}
