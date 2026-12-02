import type { Knex } from 'knex';
import type { Competitor } from '../../../../domain/entities';
import type { NewCompetitor } from '../../../../domain/value-objects';
import { toCompetitor, toCompetitorInsert } from '../../mappers/competitor.mapper';
import { TableName } from '../knex.tables';
import type { PollStatus } from '../../../../domain/enums';

/**
 * Stores a new competitor. The database makes its internal identity.
 * Gives `null`, and stores nothing, if a competitor with this public id exists (R1.5).
 */
export async function addCompetitor(
  services: { knex: Knex },
  params: { competitor: NewCompetitor },
): Promise<Competitor | null> {
  // The unique constraint of `public_id` decides, not a read before the write. Thus one of
  // two inserts at the same time stores a row, and the other gets no row.
  const [row] = await services
    .knex(TableName.COMPETITORS)
    .insert(toCompetitorInsert(params.competitor))
    .onConflict('public_id')
    .ignore()
    .returning('*');
  return row === undefined ? null : toCompetitor(row);
}

/**
 * Sets the copies of the list view to `null` when they are earlier than `before`
 * (plan section 3.5, step 2). Thus the list view agrees with the snapshots that stay (R8.1).
 * `last_polled_at` and `last_status` go together. `last_changed_at` is apart from them.
 * The last listing and the listed flag do not change (R7.3).
 */
export async function clearOldCompetitorCopies(
  services: { knex: Knex },
  params: { before: Date },
): Promise<void> {
  await services
    .knex(TableName.COMPETITORS)
    .where('last_polled_at', '<', params.before)
    .update({ last_polled_at: null, last_status: null });
  await services
    .knex(TableName.COMPETITORS)
    .where('last_changed_at', '<', params.before)
    .update({ last_changed_at: null });
}

/** `count` is text from the `pg` driver. `earliest` is `null` when no row matches. */
interface DueSummaryRow {
  count: string | number;
  earliest: Date | null;
}

/**
 * Counts the due competitors that have no poll in progress, and gives the earliest due time
 * of those competitors (R8.8). A competitor is due when its due time is not later than `now`
 * (R2.2). `earliestDueAt` is `null` if the count is 0.
 */
export async function countDueCompetitors(
  services: { knex: Knex },
  params: { now: Date; inProgress: readonly string[] },
): Promise<{ count: number; earliestDueAt: Date | null }> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where('due_at', '<=', params.now)
    .whereNotIn('id', [...params.inProgress])
    .count({ count: '*' })
    .min({ earliest: 'due_at' })
    .first<DueSummaryRow | undefined>();
  return { count: Number(row?.count ?? 0), earliestDueAt: row?.earliest ?? null };
}

/** Reads a competitor by the id that the user sent. Gives `null` if the system does not track it. */
export async function findCompetitorByPublicId(
  services: { knex: Knex },
  params: { publicId: string },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ public_id: params.publicId })
    .first();
  return row === undefined ? null : toCompetitor(row);
}

/**
 * Gives the due competitor with the earliest due time (R2.2, R2.3), or `null` if none is due.
 * A competitor is due when its due time is not later than `now`.
 * `inProgress` has the internal identities that have a poll in progress (R2.10).
 */
export async function findNextDueCompetitor(
  services: { knex: Knex },
  params: { now: Date; inProgress: readonly string[] },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where('due_at', '<=', params.now)
    .whereNotIn('id', [...params.inProgress])
    // The internal identity makes the order constant for two equal due times.
    .orderBy([{ column: 'due_at' }, { column: 'id' }])
    .first();
  return row === undefined ? null : toCompetitor(row);
}

/** Gives all competitors, in the order of their public ids, ascending (R8.1). */
export async function listCompetitors(services: { knex: Knex }): Promise<Competitor[]> {
  // The "C" collation gives the order of the character codes. Thus the order does not depend
  // on the locale of the database. The query builder has no collation option.
  const rows = await services
    .knex(TableName.COMPETITORS)
    .select()
    .orderByRaw('?? COLLATE "C" ASC', ['public_id']);
  return rows.map(toCompetitor);
}

/**
 * Reads a competitor by its internal identity and locks its row (`FOR UPDATE`).
 * `services.knex` is a transaction. The lock stays until that transaction ends, so two
 * transactions for one competitor run one after the other.
 * Gives `null` if the system removed the competitor (R1.20a).
 */
export async function lockCompetitor(
  services: { knex: Knex },
  params: { internalId: string },
): Promise<Competitor | null> {
  const row = await services
    .knex(TableName.COMPETITORS)
    .where({ id: params.internalId })
    .forUpdate()
    .first();
  return row === undefined ? null : toCompetitor(row);
}

/**
 * Removes a competitor. Its listings and its snapshots go with the row (`ON DELETE CASCADE`).
 * Gives `false` if no competitor has this public id.
 */
export async function removeCompetitor(
  services: { knex: Knex },
  params: { publicId: string },
): Promise<boolean> {
  const removed = await services
    .knex(TableName.COMPETITORS)
    .where({ public_id: params.publicId })
    .delete();
  return removed > 0;
}

/** Sets the due time of a competitor. It changes nothing if the system removed the competitor. */
export async function setCompetitorDueAt(
  services: { knex: Knex },
  params: { internalId: string; dueAt: Date },
): Promise<void> {
  await services
    .knex(TableName.COMPETITORS)
    .where({ id: params.internalId })
    .update({ due_at: params.dueAt });
}

/** Writes the state of a competitor at the end of a poll that made a snapshot. */
export async function updateCompetitorAfterPoll(
  services: { knex: Knex },
  params: {
    internalId: string;
    /** The last listing after the poll. `null` is `none`. */
    lastListingId: string | null;
    /** The listed flag after the poll. `null` is "not set". */
    listed: boolean | null;
    /** The new due time (R2.1). */
    dueAt: Date;
    lastPolledAt: Date;
    lastStatus: PollStatus;
    lastChangedAt: Date | null;
  },
): Promise<void> {
  await services.knex(TableName.COMPETITORS).where({ id: params.internalId }).update({
    last_listing_id: params.lastListingId,
    listed: params.listed,
    due_at: params.dueAt,
    last_polled_at: params.lastPolledAt,
    last_status: params.lastStatus,
    last_changed_at: params.lastChangedAt,
  });
}
