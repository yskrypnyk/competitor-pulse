import { Inject, Injectable } from '@nestjs/common';
import type { Knex } from 'knex';
import { APP_CONFIG, type AppConfig } from '../../domain/interfaces/app-config.interface';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import { schedulerLagSeconds } from '../../domain/status/scheduler-lag';
import { utcDay } from '../../domain/summary/utc-day';
import type { SystemStatus } from '../../domain/value-objects/system-status.value-object';
import { countDueCompetitors } from '../../infra/data/knex/dal/competitor/count-due-competitors';
import { countLlmCalls } from '../../infra/data/knex/dal/llm-usage/count-llm-calls';
import { KNEX } from '../../infra/data/knex/knex.constants';
import { PollingScheduler } from '../polling/polling-scheduler.service';

/** The state of the scheduler and of the LLM calls (R8.8). */
@Injectable()
export class StatusService {
  constructor(
    @Inject(KNEX) private readonly knex: Knex,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly scheduler: PollingScheduler,
  ) {}

  async status(): Promise<SystemStatus> {
    const services = { knex: this.knex };
    const now = this.clock.now();
    const due = await countDueCompetitors(services, {
      now,
      inProgress: this.scheduler.competitorsInProgress(),
    });
    // The same count as the comparison with the cap (R6.10, R6.11).
    const today = utcDay(now);
    const callsToday = await countLlmCalls(services, { from: today.start, to: today.end });
    return {
      scheduler: {
        dueCount: due.count,
        lagSeconds: schedulerLagSeconds(now, due.earliestDueAt),
      },
      llm: { callsToday, dailyCap: this.config.llmDailyCap },
    };
  }
}
