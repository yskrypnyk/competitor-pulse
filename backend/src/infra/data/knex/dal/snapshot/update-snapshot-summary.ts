import type { Knex } from 'knex';
import { SummaryStatus, type SummaryError } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

/**
 * Writes the result of one attempt for one `PENDING` snapshot (R6.19, R6.20).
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
