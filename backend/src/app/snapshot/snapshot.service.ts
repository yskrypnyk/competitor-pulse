import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import type { Snapshot } from '../../domain/entities/snapshot.entity';
import { CompetitorNotFoundError } from '../../domain/errors/competitor-not-found.error';
import { findCompetitorByPublicId } from '../../infra/data/knex/dal/competitor/find-competitor-by-public-id';
import { listSnapshots } from '../../infra/data/knex/dal/snapshot/list-snapshots';
import { KNEX } from '../../infra/data/knex/knex.constants';

/** The history of a competitor (R7, R8.5). */
@Injectable()
export class SnapshotService {
  constructor(@Inject(KNEX) private readonly knex: Knex) {}

  /**
   * Lists the snapshots of one competitor, newest first.
   *
   * @param params.id The id that the user sent for the competitor.
   * @param params.before Only snapshots whose `fetchedAt` is earlier. `null` is no limit of time.
   */
  async list(params: { id: string; limit: number; before: Date | null }): Promise<Snapshot[]> {
    const services = { knex: this.knex };
    const competitor = await findCompetitorByPublicId(services, { publicId: params.id });
    if (competitor === null) {
      throw new CompetitorNotFoundError();
    }
    return listSnapshots(services, {
      competitorId: competitor.internalId,
      limit: params.limit,
      before: params.before,
    });
  }
}
