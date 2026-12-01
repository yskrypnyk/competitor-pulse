import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import knex, { type Knex } from 'knex';
import { APP_CONFIG, type AppConfig } from '../../../domain/interfaces/app-config.interface';
import { buildKnexConfig } from './knex-config';
import './rows';

/** Injection token for the Knex instance. */
export const KNEX = Symbol('KNEX');

/**
 * Gives one Knex instance, with one connection pool, to all modules.
 * Knex opens the first connection at the first query, not at the start.
 */
@Global()
@Module({
  providers: [
    {
      provide: KNEX,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Knex => knex(buildKnexConfig(config.databaseUrl)),
    },
  ],
  exports: [KNEX],
})
export class KnexModule implements OnApplicationShutdown {
  constructor(@Inject(KNEX) private readonly db: Knex) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}
