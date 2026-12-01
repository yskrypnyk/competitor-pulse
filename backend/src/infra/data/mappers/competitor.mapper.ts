import type { Competitor } from '../../../domain/entities/competitor.entity';
import type { NewCompetitor } from '../../../domain/value-objects/new-competitor.value-object';
import type { CompetitorInsert, CompetitorRow } from '../knex/knex.tables';

/** Makes the competitor entity from a row of the `competitors` table. */
export function toCompetitor(row: CompetitorRow): Competitor {
  return {
    internalId: row.id,
    publicId: row.public_id,
    state: row.state,
    createdAt: row.created_at,
    dueAt: row.due_at,
    lastListingId: row.last_listing_id,
    listed: row.listed,
    lastPolledAt: row.last_polled_at,
    lastStatus: row.last_status,
    lastChangedAt: row.last_changed_at,
  };
}

/**
 * Makes the values for the insert of a new competitor.
 * The row has no `id`: the database makes the internal identity.
 */
export function toCompetitorInsert(competitor: NewCompetitor): CompetitorInsert {
  return {
    public_id: competitor.publicId,
    state: competitor.state,
    created_at: competitor.createdAt,
    due_at: competitor.dueAt,
  };
}
