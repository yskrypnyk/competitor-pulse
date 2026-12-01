import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Knex } from 'knex';
import type { Competitor } from '../../domain/entities/competitor.entity';
import { SourceResponseKind } from '../../domain/enums';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import { SOURCE_CLIENT, type SourceClient } from '../../domain/interfaces/source-client.interface';
import { classifyResponse } from '../../domain/polling/classify-response';
import type { SourceResponse } from '../../domain/value-objects/source-response.value-object';
import { findNextDueCompetitor } from '../../infra/data/knex/dal/competitor/find-next-due-competitor';
import { setCompetitorDueAt } from '../../infra/data/knex/dal/competitor/set-competitor-due-at';
import { KNEX } from '../../infra/data/knex/knex.constants';
import { RateGate } from '../../infra/source/rate-gate';
import { BACKGROUND_WORK, type BackgroundWorkOptions } from '../background-work';
import { PollService } from './poll.service';

/** The wait of the loop when no competitor is due, and after an error of the loop. */
const IDLE_WAIT_MS = 500;

const TOO_MANY_REQUESTS = 429;

/**
 * The scheduler loop (plan section 3.2). It starts the polls of the due competitors, in the
 * order of their due times, at the rate of the rate gate.
 *
 * The database holds the due times, so the database is the queue. The polls in progress are
 * in memory, which is correct for one backend process only.
 */
@Injectable()
export class PollingScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PollingScheduler.name);
  /** The internal identities with a poll in progress (R2.10), each with the work of its poll. */
  private readonly inProgress = new Map<string, Promise<void>>();
  /** Aborts the waits of the loop and the requests in progress. `null` when the loop is off. */
  private stopper: AbortController | null = null;
  private loop: Promise<void> = Promise.resolve();

  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SOURCE_CLIENT) private readonly source: SourceClient,
    @Inject(BACKGROUND_WORK) private readonly options: BackgroundWorkOptions,
    private readonly gate: RateGate,
    private readonly polls: PollService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.options.startBackgroundWork) {
      this.start();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
  }

  /** The number of polls in progress. */
  get pollsInProgress(): number {
    return this.inProgress.size;
  }

  /** The internal identities of the competitors with a poll in progress (R2.10, R8.8). */
  competitorsInProgress(): string[] {
    return [...this.inProgress.keys()];
  }

  /** Starts the loop. It does nothing if the loop runs. */
  start(): void {
    if (this.stopper !== null) {
      return;
    }
    this.stopper = new AbortController();
    this.loop = this.run(this.stopper.signal);
  }

  /**
   * Stops the loop and waits for its end. It also stops the requests in progress.
   * A request that it stops makes no snapshot, so the competitor gets its poll after a restart.
   */
  async stop(): Promise<void> {
    this.stopper?.abort();
    this.stopper = null;
    await this.loop;
    await Promise.all(this.inProgress.values());
  }

  private async run(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let started = false;
      try {
        started = await this.startNextPoll(stop);
      } catch (error) {
        // For example the database is not available. The loop tries again after the wait.
        this.logger.error('The scheduler loop failed to start a poll', error);
      }
      if (!started) {
        await this.clock.sleep(IDLE_WAIT_MS, stop);
      }
    }
  }

  /**
   * Starts the poll of the next due competitor. Gives `false` if the loop must wait before
   * its next pass: no competitor is due, or the loop stops.
   *
   * The order of the steps is important (plan section 3.2):
   * 1. Wait until the gate is open. Thus the query selects at the time of the request, and the
   *    competitor with the earliest due time is first also after a 429 wait (R2.3).
   * 2. Query the next due competitor.
   * 3. Take the start time at the gate, with no wait, and send the request immediately.
   *    If a 429 closed the gate during the query, the pass ends and the next pass waits.
   */
  private async startNextPoll(stop: AbortSignal): Promise<boolean> {
    if (!(await this.gate.waitUntilOpen(stop))) {
      return false;
    }

    const competitor = await findNextDueCompetitor(
      { knex: this.knex },
      { now: this.clock.now(), inProgress: this.competitorsInProgress() },
    );
    if (competitor === null) {
      return false;
    }

    if (stop.aborted) {
      return false;
    }
    if (!this.gate.tryAcquire()) {
      return true;
    }

    // R3.3: the start time of the request. The loop does not wait for the answer (R2.9).
    const fetchedAt = this.clock.now();
    const response = this.source.fetchListing(competitor.publicId, stop);
    const work = this.finishPoll(competitor, fetchedAt, response, stop).finally(() => {
      // In a `finally`, so that an error cannot leave the competitor with no more polls.
      this.inProgress.delete(competitor.internalId);
    });
    this.inProgress.set(competitor.internalId, work);
    return true;
  }

  /** Waits for the answer of the source and stores the result of the poll. It does not throw. */
  private async finishPoll(
    competitor: Competitor,
    fetchedAt: Date,
    pendingResponse: Promise<SourceResponse>,
    stop: AbortSignal,
  ): Promise<void> {
    try {
      const response = await pendingResponse;
      if (stop.aborted) {
        return;
      }
      if (response.kind === SourceResponseKind.ANSWER && response.status === TOO_MANY_REQUESTS) {
        // R2.7: a 429 is not a poll. It makes no snapshot and does not change the due time, so
        // a later pass of the loop polls the competitor again, after the wait of the gate.
        this.gate.onRateLimited(response.retryAfter);
        return;
      }
      await this.polls.record({
        competitorId: competitor.internalId,
        fetchedAt,
        result: classifyResponse(response),
      });
    } catch (error) {
      this.logger.error(`The poll of ${competitor.publicId} failed`, error);
      await this.postpone(competitor, fetchedAt);
    }
  }

  /**
   * After an error, moves the due time as a poll does (R2.1).
   * If not, the competitor stays due, and the loop polls it again and again with no wait.
   */
  private async postpone(competitor: Competitor, fetchedAt: Date): Promise<void> {
    try {
      await setCompetitorDueAt(
        { knex: this.knex },
        { internalId: competitor.internalId, dueAt: this.polls.nextDueAt(fetchedAt) },
      );
    } catch (error) {
      this.logger.error(`The due time of ${competitor.publicId} did not change`, error);
    }
  }
}
