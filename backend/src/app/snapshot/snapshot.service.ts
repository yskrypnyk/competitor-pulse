import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { Competitor, Snapshot } from '../../domain/entities';
import { CompetitorNotFoundError } from '../../domain/errors';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import { type RecentChanges, recentChanges, recentChangesSince } from '../../domain/recent-changes';
import { findCompetitorByPublicId } from '../../infra/data/knex/dal/competitor';
import { listChangedSnapshotsSince, listSnapshots } from '../../infra/data/knex/dal/snapshot';
import { KNEX } from '../../infra/data/knex/knex.constants';

@Injectable()
export class SnapshotService {
  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Throws if the system does not track the competitor. */
  private async competitor(publicId: string): Promise<Competitor> {
    const competitor = await findCompetitorByPublicId({ knex: this.knex }, { publicId });
    if (competitor === null) {
      throw new CompetitorNotFoundError();
    }
    return competitor;
  }

  /**
   * @param params.id The id that the user sent for the competitor.
   * @param params.before Only snapshots whose `fetchedAt` is earlier. `null` is no limit of time.
   */
  async list(params: { id: string; limit: number; before: Date | null }): Promise<Snapshot[]> {
    const competitor = await this.competitor(params.id);
    return listSnapshots(
      { knex: this.knex },
      {
        competitorId: competitor.internalId,
        limit: params.limit,
        before: params.before,
      },
    );
  }

  async recentChanges(params: { id: string }): Promise<RecentChanges> {
    const competitor = await this.competitor(params.id);
    const now = this.clock.now();
    const snapshots = await listChangedSnapshotsSince(
      { knex: this.knex },
      { competitorId: competitor.internalId, since: recentChangesSince(now) },
    );
    return recentChanges(now, snapshots);
  }
}
