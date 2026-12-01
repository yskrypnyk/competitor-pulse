import { type DynamicModule, Module } from '@nestjs/common';
import { HealthController } from './api/health.controller';
import type { AppConfig } from './domain/interfaces/app-config.interface';
import { ClockModule } from './infra/clock/clock.module';
import { ConfigModule } from './infra/config/config.module';
import { KnexModule } from './infra/data/knex/knex.module';

@Module({})
export class AppModule {
  /** The caller validates the configuration first, so that an invalid value stops the start. */
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config), ClockModule, KnexModule],
      controllers: [HealthController],
    };
  }
}
