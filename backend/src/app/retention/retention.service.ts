import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Knex } from 'knex';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import { retentionLimit } from '../../domain/retention/retention-limit';
import { clearOldCompetitorCopies } from '../../infra/data/knex/dal/competitor/clear-old-competitor-copies';
import { deleteUnusedOldListings } from '../../infra/data/knex/dal/listing/delete-unused-old-listings';
import { deleteOldLlmUsage } from '../../infra/data/knex/dal/llm-usage/delete-old-llm-usage';
import { deleteOldSnapshots } from '../../infra/data/knex/dal/snapshot/delete-old-snapshots';
import { KNEX } from '../../infra/data/knex/knex.constants';
import { BACKGROUND_WORK, type BackgroundWorkOptions } from '../background-work';

/** R7.2: the time between two runs of the job. */
const RUN_INTERVAL_MS = 60 * 60 * 1000;

/** The maximum number of rows that one statement removes (plan section 3.5). */
export const RETENTION_GROUP_SIZE = 5000;

/**
 * The retention job (plan section 3.5). It runs at the start and then one time each hour.
 * It applies to `ACTIVE` and `PAUSED` competitors (R1.14).
 */
@Injectable()
export class RetentionService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RetentionService.name);
  /** Aborts the wait of the loop. `null` when the loop is off. */
  private stopper: AbortController | null = null;
  private loop: Promise<void> = Promise.resolve();

  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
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

  /** Stops the loop and waits for its end. A run in progress completes first. */
  async stop(): Promise<void> {
    this.stopper?.abort();
    this.stopper = null;
    await this.loop;
  }

  private async run(stop: AbortSignal): Promise<void> {
    while (!stop.aborted) {
      try {
        await this.runOnce();
      } catch (error) {
        // The next run tries again. The rows stay until then.
        this.logger.error('A run of the retention job failed', error);
      }
      await this.clock.sleep(RUN_INTERVAL_MS, stop);
    }
  }

  /**
   * Does one run, in the order of plan section 3.5. Each step is a group of short statements,
   * not one transaction, so the job does not hold locks that delay a poll.
   * `options.groupSize` is the maximum number of rows that one statement removes.
   */
  async runOnce(options: { groupSize?: number } = {}): Promise<void> {
    const groupSize = options.groupSize ?? RETENTION_GROUP_SIZE;
    const services = { knex: this.knex };
    const before = retentionLimit(this.clock.now(), this.config.retentionDays);

    // 1. Snapshots older than the limit (R7.2).
    while ((await deleteOldSnapshots(services, { before, groupSize })) > 0) {
      // Each group is one statement.
    }
    // 2. The copies of the list view (R8.1). The last listing and the listed flag stay (R7.3).
    await clearOldCompetitorCopies(services, { before });
    // 3. Old listings that no snapshot uses and that are not a last listing (R7.3).
    while ((await deleteUnusedOldListings(services, { before, groupSize })) > 0) {
      // Each group is one statement.
    }
    // 4. Usage records older than the limit (R11.9). The current UTC day is never older,
    //    because RETENTION_DAYS is 1 or more, so the daily count does not change.
    await deleteOldLlmUsage(services, { before });
  }
}
