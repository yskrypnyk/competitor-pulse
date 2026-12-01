import { Inject, Injectable } from '@nestjs/common';
import { changedInLast24Hours } from '../../domain/competitor/changed-in-last-24-hours';
import { validateCompetitorId } from '../../domain/competitor/validate-competitor-id';
import type { Competitor } from '../../domain/entities/competitor.entity';
import { CompetitorState } from '../../domain/enums';
import { CompetitorAlreadyTrackedError } from '../../domain/errors/competitor-already-tracked.error';
import { CompetitorNotFoundError } from '../../domain/errors/competitor-not-found.error';
import { InvalidCompetitorIdError } from '../../domain/errors/invalid-competitor-id.error';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import {
  COMPETITOR_REPOSITORY,
  type CompetitorRepository,
} from '../../domain/interfaces/competitor-repository.interface';
import type { CompetitorOverview } from '../../domain/value-objects/competitor-overview.value-object';

/** The use cases of tracking (R1). */
@Injectable()
export class CompetitorService {
  constructor(
    @Inject(COMPETITOR_REPOSITORY) private readonly competitors: CompetitorRepository,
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
    const competitor = await this.competitors.add({
      publicId: validation.id,
      state: CompetitorState.ACTIVE,
      createdAt: now,
      dueAt: now,
    });
    if (competitor === null) {
      throw new CompetitorAlreadyTrackedError();
    }
    return competitor;
  }

  /** Lists all competitors in the order of their ids (R8.1). */
  async list(): Promise<CompetitorOverview[]> {
    const competitors = await this.competitors.list();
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
    const removed = await this.competitors.remove(id);
    if (!removed) {
      throw new CompetitorNotFoundError();
    }
  }
}
