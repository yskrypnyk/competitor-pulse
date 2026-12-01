import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { PollStatus } from '../../domain/enums';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { decideChange } from '../../domain/polling/decide-change';
import { initialSummary } from '../../domain/summary/initial-summary';
import type { PollResult } from '../../domain/value-objects/poll-result.value-object';
import { lockCompetitor } from '../../infra/data/knex/dal/competitor/lock-competitor';
import { updateCompetitorAfterPoll } from '../../infra/data/knex/dal/competitor/update-competitor-after-poll';
import { getListing } from '../../infra/data/knex/dal/listing/get-listing';
import { insertListing } from '../../infra/data/knex/dal/listing/insert-listing';
import { insertSnapshot } from '../../infra/data/knex/dal/snapshot/insert-snapshot';
import { KNEX } from '../../infra/data/knex/knex.constants';

/** Stores the result of one poll. */
@Injectable()
export class PollService {
  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * The poll transaction (plan section 3.2): all writes of one poll, in one database transaction.
   * The snapshot exists after it. Summary work starts later and in a different transaction, so
   * a failure in the summary work cannot remove the snapshot (R3.6).
   *
   * @param params.competitorId The internal identity of the competitor (R1.20).
   * @param params.fetchedAt The start time of the request (R3.3).
   */
  async record(params: {
    competitorId: string;
    fetchedAt: Date;
    result: PollResult;
  }): Promise<void> {
    const { competitorId, fetchedAt, result } = params;

    await this.knex.transaction(async (transaction) => {
      const services = { knex: transaction };

      // The lock makes two results for one competitor run one after the other.
      const competitor = await lockCompetitor(services, { internalId: competitorId });
      if (competitor === null) {
        // R1.20a: the user removed the competitor during the poll. The result is not stored.
        return;
      }

      const last =
        competitor.lastListingId === null
          ? null
          : await getListing(services, { id: competitor.lastListingId });
      const decision = decideChange(last?.listing ?? null, competitor.listed, result);

      // A new `listings` row only when the listing of this poll becomes the last listing.
      // Thus snapshots with no change refer to the same row (R5.4).
      let lastListingId = competitor.lastListingId;
      if (decision.lastListingReplaced && decision.lastListing !== null) {
        lastListingId = await insertListing(services, {
          competitorId,
          listing: decision.lastListing,
          createdAt: fetchedAt,
        });
      }

      await insertSnapshot(services, {
        snapshot: {
          competitorId,
          fetchedAt,
          status: result.status,
          error: result.status === PollStatus.FAILED ? result.error : null,
          // An `OK` snapshot shows the last listing after the poll.
          listingId: result.status === PollStatus.OK ? lastListingId : null,
          partialListing: result.status === PollStatus.INCOMPLETE ? result.listing : null,
          changed: decision.changed,
          firstListing: decision.firstListing,
          changes: decision.changes,
          ...initialSummary(decision.changes),
        },
      });

      await updateCompetitorAfterPoll(services, {
        internalId: competitorId,
        lastListingId,
        listed: decision.listed,
        dueAt: this.nextDueAt(fetchedAt),
        lastPolledAt: fetchedAt,
        lastStatus: result.status,
        lastChangedAt: decision.changed ? fetchedAt : competitor.lastChangedAt,
      });
    });
  }

  /** R2.1: the start time of the poll plus the poll interval. */
  nextDueAt(pollStartedAt: Date): Date {
    return new Date(pollStartedAt.getTime() + this.config.pollIntervalSeconds * 1000);
  }
}
