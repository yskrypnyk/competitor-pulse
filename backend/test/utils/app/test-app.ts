import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { configureApp } from '../../../src/api/common/configure-app';
import { AppModule } from '../../../src/app.module';
import { CLOCK } from '../../../src/domain/interfaces/clock.interface';
import { loadConfig } from '../../../src/infra/config/config';
import { createTestDatabase } from '../database/test-database';
import { FakeClock } from '../fakers/fake-clock';

/** The start time of the fake clock in a test application. */
export const TEST_START_TIME = new Date('2026-09-10T12:00:00.000Z');

export interface TestApp {
  /** The HTTP server, for Supertest. */
  readonly server: Server;
  /** A second connection to the database of the application, to prepare and to examine rows. */
  readonly knex: Knex;
  readonly clock: FakeClock;
  close(): Promise<void>;
}

/**
 * Starts the full backend with its own empty database and a fake clock.
 * `env` sets more environment variables of R10.4.
 */
export async function createTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const database = await createTestDatabase();
  const clock = new FakeClock(TEST_START_TIME);
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(loadConfig({ ...env, DATABASE_URL: database.url }))],
  })
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();
  const app = configureApp(moduleRef.createNestApplication<INestApplication<Server>>());
  await app.init();

  return {
    server: app.getHttpServer(),
    knex: database.knex,
    clock,
    async close(): Promise<void> {
      await app.close();
      await database.destroy();
    },
  };
}
