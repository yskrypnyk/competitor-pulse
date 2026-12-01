import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { LlmOperation, SummaryError, SummaryStatus } from '../../domain/enums';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import {
  LLM_CONNECTOR,
  type LlmAnswer,
  type LlmConnector,
} from '../../domain/interfaces/llm-connector.interface';
import { buildSummaryRequest } from '../../domain/summary/build-summary-request';
import { nextAttempt } from '../../domain/summary/next-attempt';
import { parseSummaryAnswer } from '../../domain/summary/parse-summary-answer';
import { utcDay } from '../../domain/summary/utc-day';
import type { PendingSummary } from '../../domain/value-objects/pending-summary.value-object';
import type { SummaryResult } from '../../domain/value-objects/summary-result.value-object';
import { countLlmCalls } from '../../infra/data/knex/dal/llm-usage/count-llm-calls';
import { findReadySummaries } from '../../infra/data/knex/dal/snapshot/find-ready-summaries';
import { markReadySummariesCapReached } from '../../infra/data/knex/dal/snapshot/mark-ready-summaries-cap-reached';
import { updateSnapshotSummary } from '../../infra/data/knex/dal/snapshot/update-snapshot-summary';
import { KNEX } from '../../infra/data/knex/knex.constants';
import { BACKGROUND_WORK, type BackgroundWorkOptions } from '../background-work';

/** R6.3a: the maximum time from the end of a pass to the start of the next pass. */
const PASS_WAIT_MS = 5000;

/**
 * The summary work (plan section 3.3). One loop does one pass at a time, so the system has a
 * maximum of one LLM call in progress (R6.5), and the comparison with the cap has no race.
 * Polling does not wait for this work (R6.3). The work starts after the poll transaction, in
 * other transactions, so a failure here does not remove a snapshot (R3.6).
 */
@Injectable()
export class SummaryWorker implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(SummaryWorker.name);
  /** Aborts the wait of the loop and the call in progress. `null` when the loop is off. */
  private stopper: AbortController | null = null;
  private loop: Promise<void> = Promise.resolve();

  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(LLM_CONNECTOR) private readonly llm: LlmConnector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(BACKGROUND_WORK) private readonly options: BackgroundWorkOptions,
  ) {}

  onApplicationBootstrap(): void {
    if (this.options.startBackgroundWork) {
      this.start();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.stop();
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
   * Stops the loop and waits for its end. It also stops a call in progress. The usage record of
   * that call stays, and the attempt count of its snapshots does not increase (R6.24).
   */
  async stop(): Promise<void> {
    this.stopper?.abort();
    this.stopper = null;
    await this.loop;
  }

  private async run(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      let called = false;
      try {
        called = await this.runPass(stop);
      } catch (error) {
        // For example the database is not available. The snapshots stay as they are.
        this.logger.error('A pass of the summary work failed', error);
      }
      // A pass that made a call is followed by the next pass at once (plan section 3.3).
      if (!called) {
        await this.clock.sleep(PASS_WAIT_MS, stop);
      }
    }
  }

  /**
   * Does one pass (R6.3a): the comparison with the cap (R6.11), then one batch if the cap
   * permits it. Gives `true` if the pass made an LLM call.
   */
  async runPass(stop?: AbortSignal): Promise<boolean> {
    const services = { knex: this.knex };
    const now = this.clock.now();

    const today = utcDay(now);
    const callsToday = await countLlmCalls(services, { from: today.start, to: today.end });
    if (callsToday >= this.config.llmDailyCap) {
      await markReadySummariesCapReached(services, { now });
      return false;
    }

    const batch = await findReadySummaries(services, { now, limit: this.config.llmBatchSize });
    if (batch.length === 0) {
      return false;
    }

    const request = buildSummaryRequest(batch, this.config.llmBatchSize);
    let answer: LlmAnswer;
    try {
      answer = await this.llm.complete(
        { operation: LlmOperation.CHANGE_SUMMARY, ...request, itemCount: batch.length },
        stop,
      );
    } catch (error) {
      // R6.13a: an error that R6.12 does not name, for example a usage record that the
      // connector cannot store. It is a failed attempt, so R6.20 gives it a limit.
      this.logger.error('An LLM call stopped with an error that has no name in R6.12', error);
      answer = { ok: false, error: SummaryError.ERROR };
    }
    if (stop?.aborted === true) {
      // R6.24: the call did not end, so it is not an attempt.
      return true;
    }

    const results: SummaryResult[] = answer.ok
      ? parseSummaryAnswer(answer.text, batch, this.config.llmBatchSize)
      : batch.map((item) => ({ snapshotId: item.snapshotId, ok: false, error: answer.error }));
    const finishedAt = this.clock.now();
    for (const item of batch) {
      await this.write(item, results, finishedAt);
    }
    return true;
  }

  /** Writes the result of this attempt for one snapshot (R6.19, R6.20, R6.21). */
  private async write(
    item: PendingSummary,
    results: readonly SummaryResult[],
    now: Date,
  ): Promise<void> {
    const services = { knex: this.knex };
    const attempts = item.attempts + 1;
    const result = results.find((candidate) => candidate.snapshotId === item.snapshotId);
    if (result?.ok === true) {
      await updateSnapshotSummary(services, {
        id: item.snapshotId,
        summaryStatus: SummaryStatus.READY,
        summary: result.summary,
        summaryError: null,
        attempts,
        retryAt: null,
      });
      return;
    }

    const next = nextAttempt(attempts, this.config.llmMaxAttempts, now);
    await updateSnapshotSummary(services, {
      id: item.snapshotId,
      summaryStatus: next.summaryStatus,
      summary: null,
      // R6.21: the error is stored only with `FAILED`.
      summaryError:
        next.summaryStatus === SummaryStatus.FAILED
          ? (result?.error ?? SummaryError.INVALID_RESPONSE)
          : null,
      attempts,
      retryAt: next.retryAt,
    });
  }
}
