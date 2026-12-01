import { type DynamicModule, Module } from '@nestjs/common';
import { ApiModule } from './api/api.module';
import type { AppConfig } from './domain/interfaces/app-config.interface';
import { ClockModule } from './infra/clock/clock.module';
import { ConfigModule } from './infra/config/config.module';
import { KnexModule } from './infra/data/knex/knex.module';

/**
 * Puts the layers together. The `infra` modules are global, so the `app` services get the
 * clock and the repositories through the tokens of `domain/interfaces`.
 */
@Module({})
export class AppModule {
  /** The caller validates the configuration first, so that an invalid value stops the start. */
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config), ClockModule, KnexModule, ApiModule],
    };
  }
}
