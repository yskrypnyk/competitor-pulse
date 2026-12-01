import type { Competitor } from '../entities/competitor.entity';

/** A competitor with the values of the list view that depend on the time of the request. */
export interface CompetitorOverview {
  readonly competitor: Competitor;
  /** R8.2. */
  readonly changedInLast24h: boolean;
}
