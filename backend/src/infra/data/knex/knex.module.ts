import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import knex, { type Knex } from 'knex';
import { APP_CONFIG, type AppConfig } from '../../../domain/interfaces/app-config.interface';
import {
  COMPETITOR_REPOSITORY,
  type CompetitorRepository,
} from '../../../domain/interfaces/competitor-repository.interface';
import { addCompetitor, listCompetitors, removeCompetitor } from './dal/competitor.dal';
import { KNEX } from './knex.constants';
import { buildKnexConfig } from './knex-config';
import './rows';

/**
 * Gives one Knex instance, with one connection pool, to the repositories.
 * Knex opens the first connection at the first query, not at the start.
 *
 * This module binds each repository interface of `domain/interfaces` to the functions of its
 * file in `dal`. The other layers get a repository through its token and do not see Knex.
 */
@Global()
@Module({
  providers: [
    {
      provide: KNEX,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): Knex => knex(buildKnexConfig(config.databaseUrl)),
    },
    {
      provide: COMPETITOR_REPOSITORY,
      inject: [KNEX],
      useFactory: (db: Knex): CompetitorRepository => ({
        add: (competitor) => addCompetitor(db, competitor),
        list: () => listCompetitors(db),
        remove: (publicId) => removeCompetitor(db, publicId),
      }),
    },
  ],
  exports: [COMPETITOR_REPOSITORY],
})
export class KnexModule implements OnApplicationShutdown {
  constructor(@Inject(KNEX) private readonly db: Knex) {}

  async onApplicationShutdown(): Promise<void> {
    await this.db.destroy();
  }
}
