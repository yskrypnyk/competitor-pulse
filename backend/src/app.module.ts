import { type DynamicModule, Module } from '@nestjs/common';
import { ApiModule } from './api/api.module';
import { BACKGROUND_WORK, type BackgroundWorkOptions } from './app/background-work';
import { PollingModule } from './app/polling/polling.module';
import { RetentionModule } from './app/retention/retention.module';
import { SummaryModule } from './app/summary/summary.module';
import type { AppConfig } from './domain/interfaces/app-config.interface';
import { ClockModule } from './infra/clock/clock.module';
import { ConfigModule } from './infra/config/config.module';
import { KnexModule } from './infra/data/knex/knex.module';

/**
 * Puts the layers together. The `infra` modules are global, so each `app` service gets the
 * clock and the Knex instance through their tokens.
 */
@Module({})
export class AppModule {
  /**
   * The caller validates the configuration first, so that an invalid value stops the start.
   * `options.startBackgroundWork` is `false` in a test that makes each poll itself.
   */
  static forRoot(
    config: AppConfig,
    options: BackgroundWorkOptions = { startBackgroundWork: true },
  ): DynamicModule {
    return {
      module: AppModule,
      global: true,
      imports: [
        ConfigModule.forRoot(config),
        ClockModule,
        KnexModule,
        PollingModule,
        SummaryModule,
        RetentionModule,
        ApiModule,
      ],
      providers: [{ provide: BACKGROUND_WORK, useValue: options }],
      exports: [BACKGROUND_WORK],
    };
  }
}
