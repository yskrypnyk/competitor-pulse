import type { Competitor } from '../entities/competitor.entity';
import type { CompetitorState } from '../enums';

/** The values of a competitor that the system does not track yet. */
export interface NewCompetitor {
  readonly publicId: string;
  readonly state: CompetitorState;
  readonly createdAt: Date;
  readonly dueAt: Date;
}

/** The stored competitors. */
export interface CompetitorRepository {
  /**
   * Stores a new competitor with a new internal identity.
   * Gives `null`, and stores nothing, if a competitor with this public id exists (R1.5).
   * This is correct also for two calls at the same time.
   */
  add(competitor: NewCompetitor): Promise<Competitor | null>;

  /** All competitors, in the order of their public ids, ascending (R8.1). */
  list(): Promise<Competitor[]>;

  /**
   * Removes a competitor with its snapshots and its listings (R1.18).
   * Gives `false` if no competitor has this public id.
   */
  remove(publicId: string): Promise<boolean>;
}

/** Injection token for the `CompetitorRepository`. */
export const COMPETITOR_REPOSITORY = Symbol('COMPETITOR_REPOSITORY');
