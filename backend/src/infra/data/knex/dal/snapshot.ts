import type { Knex } from 'knex';
import { TableName, type SnapshotRow } from '../knex.tables';
import { SummaryStatus, type SummaryError } from '../../../../domain/enums';
import type { PendingSummary, NewSnapshot } from '../../../../domain/value-objects';
import {
  toSnapshotInsert,
  type SnapshotWithListingRow,
  toSnapshot,
} from '../../mappers/snapshot.mapper';
import type { Snapshot } from '../../../../domain/entities';
import type { ChangedSnapshot } from '../../../../domain/recent-changes';

/**
 * Gives the number of removed snapshots. The caller repeats it until the number is 0.
 * A group of a limited size keeps each statement short.
 */
export async function deleteOldSnapshots(
  services: { knex: Knex },
  params: { before: Date; groupSize: number },
): Promise<number> {
  const { knex } = services;
  return knex(TableName.SNAPSHOTS)
    .whereIn(
      'id',
      knex(TableName.SNAPSHOTS)
        .select('id')
        .where('fetched_at', '<', params.before)
        .limit(params.groupSize),
    )
    .delete();
}

type ReadySummaryRow = Pick<SnapshotRow, 'id' | 'changes' | 'summary_attempts'> & {
  public_id: string;
};

/** A snapshot is ready if it has no retry time, or if its retry time is not later than `now`. */
export async function findReadySummary(
  services: { knex: Knex },
  params: { now: Date },
): Promise<PendingSummary | null> {
  const row = await services
    .knex(TableName.SNAPSHOTS)
    .join(TableName.COMPETITORS, 'competitors.id', 'snapshots.competitor_id')
    .where('snapshots.summary_status', SummaryStatus.PENDING)
    .where((ready) => {
      void ready
        .whereNull('snapshots.summary_retry_at')
        .orWhere('snapshots.summary_retry_at', '<=', params.now);
    })
    .orderBy([
      { column: 'snapshots.fetched_at', order: 'asc' },
      { column: 'snapshots.id', order: 'asc' },
    ])
    .first<ReadySummaryRow | undefined>(
      'snapshots.id',
      'snapshots.changes',
      'snapshots.summary_attempts',
      { public_id: 'competitors.public_id' },
    );
  return row === undefined
    ? null
    : {
        snapshotId: row.id,
        competitorId: row.public_id,
        changes: row.changes,
        attempts: row.summary_attempts,
      };
}

/**
 * Gives the snapshots of one competitor with `changed: true` whose `fetchedAt` is later than
 * `since`, oldest first (R8.9). It uses the index on `(competitor_id, fetched_at DESC)`.
 */
export async function listChangedSnapshotsSince(
  services: { knex: Knex },
  params: { competitorId: string; since: Date },
): Promise<ChangedSnapshot[]> {
  const rows = await services
    .knex(TableName.SNAPSHOTS)
    .where('competitor_id', params.competitorId)
    .where('changed', true)
    .where('fetched_at', '>', params.since)
    .orderBy([
      { column: 'fetched_at', order: 'asc' },
      { column: 'id', order: 'asc' },
    ])
    .select<Pick<SnapshotRow, 'fetched_at' | 'changes'>[]>('fetched_at', 'changes');
  return rows.map((row) => ({ fetchedAt: row.fetched_at, changes: row.changes }));
}

export async function insertSnapshot(
  services: { knex: Knex },
  params: { snapshot: NewSnapshot },
): Promise<string> {
  const [row] = await services
    .knex(TableName.SNAPSHOTS)
    .insert(toSnapshotInsert(params.snapshot))
    .returning('id');
  if (row === undefined) {
    throw new Error('The insert of a snapshot returned no row');
  }
  return row.id;
}

/**
 * It uses the index on `(competitor_id, fetched_at DESC)`.
 *
 * @param params.competitorId The internal identity of the competitor.
 * @param params.before Only snapshots whose `fetchedAt` is earlier. `null` is no limit of time.
 */
export async function listSnapshots(
  services: { knex: Knex },
  params: { competitorId: string; limit: number; before: Date | null },
): Promise<Snapshot[]> {
  const query = services
    .knex(TableName.SNAPSHOTS)
    .leftJoin(TableName.LISTINGS, 'listings.id', 'snapshots.listing_id')
    .where('snapshots.competitor_id', params.competitorId)
    .orderBy([
      { column: 'snapshots.fetched_at', order: 'desc' },
      { column: 'snapshots.id', order: 'desc' },
    ])
    .limit(params.limit);
  if (params.before !== null) {
    void query.where('snapshots.fetched_at', '<', params.before);
  }

  const rows = await query.select<SnapshotWithListingRow[]>('snapshots.*', {
    listing_title: 'listings.title',
    listing_tagline: 'listings.tagline',
    listing_description: 'listings.description',
    listing_price_original_text: 'listings.price_original_text',
    listing_price_amount_cents: 'listings.price_amount_cents',
    listing_price_currency: 'listings.price_currency',
    listing_price_period: 'listings.price_period',
  });
  return rows.map(toSnapshot);
}

/** A snapshot that waits for its retry time stays `PENDING`. */
export async function markReadySummariesCapReached(
  services: { knex: Knex },
  params: { now: Date },
): Promise<number> {
  return services
    .knex(TableName.SNAPSHOTS)
    .where('summary_status', SummaryStatus.PENDING)
    .where((ready) => {
      void ready.whereNull('summary_retry_at').orWhere('summary_retry_at', '<=', params.now);
    })
    .update({ summary_status: SummaryStatus.CAP_REACHED });
}

/**
 * Writes the result of one attempt for one `PENDING` snapshot.
 * It changes no other snapshot. If the user removed the snapshot during the call, it changes
 * nothing (R1.20a). Gives `true` if it changed the snapshot.
 */
export async function updateSnapshotSummary(
  services: { knex: Knex },
  params: {
    id: string;
    summaryStatus: SummaryStatus;
    summary: string | null;
    summaryError: SummaryError | null;
    attempts: number;
    retryAt: Date | null;
  },
): Promise<boolean> {
  const count = await services
    .knex(TableName.SNAPSHOTS)
    .where({ id: params.id, summary_status: SummaryStatus.PENDING })
    .update({
      summary_status: params.summaryStatus,
      summary: params.summary,
      summary_error: params.summaryError,
      summary_attempts: params.attempts,
      summary_retry_at: params.retryAt,
    });
  return count > 0;
}
