import type { Knex } from 'knex';
import { SummaryStatus } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

/**
 * Sets `CAP_REACHED` on each `PENDING` snapshot that is ready at `now` (R6.11).
 * A snapshot that waits for its retry time stays `PENDING`. Gives the number of snapshots.
 */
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
