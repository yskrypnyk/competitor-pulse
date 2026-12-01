import type { Knex } from 'knex';
import type { Competitor } from '../../../../domain/entities/competitor.entity';
import type { NewCompetitor } from '../../../../domain/interfaces/competitor-repository.interface';
import { toCompetitor, toCompetitorInsert } from '../../mappers/competitor.mapper';
import { TableName } from '../table-names';

/**
 * The queries of the `competitors` table.
 * Each function gets the connection as `db`. This can be the Knex instance or a transaction.
 */

/**
 * Stores a new competitor. The database makes its internal identity.
 * Gives `null`, and stores nothing, if a competitor with this public id exists (R1.5).
 */
export async function addCompetitor(
  db: Knex,
  competitor: NewCompetitor,
): Promise<Competitor | null> {
  // The unique constraint of `public_id` decides, not a read before the write. Thus one of
  // two inserts at the same time stores a row, and the other gets no row.
  const [row] = await db(TableName.COMPETITORS)
    .insert(toCompetitorInsert(competitor))
    .onConflict('public_id')
    .ignore()
    .returning('*');
  return row === undefined ? null : toCompetitor(row);
}

/** All competitors, in the order of their public ids, ascending (R8.1). */
export async function listCompetitors(db: Knex): Promise<Competitor[]> {
  // The "C" collation gives the order of the character codes. Thus the order does not depend
  // on the locale of the database. The query builder has no collation option.
  const rows = await db(TableName.COMPETITORS)
    .select()
    .orderByRaw('?? COLLATE "C" ASC', ['public_id']);
  return rows.map(toCompetitor);
}

/**
 * Removes a competitor. Its listings and its snapshots go with the row (`ON DELETE CASCADE`).
 * Gives `false` if no competitor has this public id.
 */
export async function removeCompetitor(db: Knex, publicId: string): Promise<boolean> {
  const removed = await db(TableName.COMPETITORS).where({ public_id: publicId }).delete();
  return removed > 0;
}
