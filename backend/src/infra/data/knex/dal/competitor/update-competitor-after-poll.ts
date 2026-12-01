import type { Knex } from 'knex';
import type { PollStatus } from '../../../../../domain/enums';
import { TableName } from '../../knex.tables';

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
