import type { Knex } from 'knex';
import { SummaryStatus } from '../../../../../domain/enums';
import type { PendingSummary } from '../../../../../domain/value-objects/pending-summary.value-object';
import { type SnapshotRow, TableName } from '../../knex.tables';

/** The columns that the query reads: the snapshot and the id of its competitor. */
type ReadySummaryRow = Pick<SnapshotRow, 'id' | 'changes' | 'summary_attempts'> & {
  public_id: string;
};

/**
 * Gives the `PENDING` snapshot that is ready for summary work at `now` (R6.4) and has the
 * earliest `fetchedAt` (R6.6), or `null`. A snapshot is ready if it has no retry time, or if its
 * retry time is not later than `now`.
 */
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
