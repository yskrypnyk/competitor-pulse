import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { changedInLast24Hours } from '../../domain/competitor/changed-in-last-24-hours';
import { validateCompetitorId } from '../../domain/competitor/validate-competitor-id';
import type { Competitor } from '../../domain/entities/competitor.entity';
import { CompetitorState } from '../../domain/enums';
import { CompetitorAlreadyTrackedError } from '../../domain/errors/competitor-already-tracked.error';
import { CompetitorNotFoundError } from '../../domain/errors/competitor-not-found.error';
import { InvalidCompetitorIdError } from '../../domain/errors/invalid-competitor-id.error';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import type { CompetitorOverview } from '../../domain/value-objects/competitor-overview.value-object';
import { addCompetitor } from '../../infra/data/knex/dal/competitor/add-competitor';
import { listCompetitors } from '../../infra/data/knex/dal/competitor/list-competitors';
import { removeCompetitor } from '../../infra/data/knex/dal/competitor/remove-competitor';
import { KNEX } from '../../infra/data/knex/knex.constants';

/** The use cases of tracking (R1). */
@Injectable()
export class CompetitorService {
  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /**
   * Adds a competitor (R1.1 to R1.8). `id` is the value of the request, of any type.
   * This sends no request to the source: the first poll finds out if the source has the id (R1.7).
   */
  async add(id: unknown): Promise<Competitor> {
    const validation = validateCompetitorId(id);
    if (!validation.valid) {
      throw new InvalidCompetitorIdError();
    }

    // R1.8: the due time is the creation time, so the first poll starts as soon as possible.
    const now = this.clock.now();
    const competitor = await addCompetitor(
      { knex: this.knex },
      {
        competitor: {
          publicId: validation.id,
          state: CompetitorState.ACTIVE,
          createdAt: now,
          dueAt: now,
        },
      },
    );
    if (competitor === null) {
      throw new CompetitorAlreadyTrackedError();
    }
    return competitor;
  }

  /** Lists all competitors in the order of their ids (R8.1). */
  async list(): Promise<CompetitorOverview[]> {
    const competitors = await listCompetitors({ knex: this.knex });
    // One time for the full list, so that all competitors use the same time of the request.
    const now = this.clock.now();
    return competitors.map((competitor) => ({
      competitor,
      changedInLast24h: changedInLast24Hours(competitor.lastChangedAt, now),
    }));
  }

  /**
   * Removes a competitor with its snapshots and its listings (R1.17 to R1.19).
   * The state of the competitor does not matter. The usage records of its LLM calls stay (R11.8).
   */
  async remove(id: string): Promise<void> {
    const removed = await removeCompetitor({ knex: this.knex }, { publicId: id });
    if (!removed) {
      throw new CompetitorNotFoundError();
    }
  }
}
