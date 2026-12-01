import type { Server } from 'node:http';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Knex } from 'knex';
import { configureApp } from '../../../src/api/common/configure-app';
import { AppModule } from '../../../src/app.module';
import { CLOCK } from '../../../src/domain/interfaces/clock.interface';
import {
  LLM_CONNECTOR,
  type LlmConnector,
} from '../../../src/domain/interfaces/llm-connector.interface';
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
  /** Gives a service of the application. */
  get<T>(type: Type<T>): T;
  close(): Promise<void>;
}

/**
 * Starts the full backend with its own empty database and a fake clock.
 * By default the background loops do not start, so a test of the API sees no poll that it did
 * not make. A test of a loop gets the loop with `get` and starts it.
 * `env` sets more environment variables of R10.4.
 * `options.llmConnector` replaces the LLM connector. Without it, the application uses the real
 * connector at `LLM_BASE_URL`.
 */
export async function createTestApp(
  env: Record<string, string> = {},
  options: { startBackgroundWork: boolean; llmConnector?: LlmConnector } = {
    startBackgroundWork: false,
  },
): Promise<TestApp> {
  const database = await createTestDatabase();
  const clock = new FakeClock(TEST_START_TIME);
  let builder = Test.createTestingModule({
    imports: [
      AppModule.forRoot(loadConfig({ ...env, DATABASE_URL: database.url }), {
        startBackgroundWork: options.startBackgroundWork,
      }),
    ],
  })
    .overrideProvider(CLOCK)
    .useValue(clock);
  if (options.llmConnector !== undefined) {
    builder = builder.overrideProvider(LLM_CONNECTOR).useValue(options.llmConnector);
  }
  const moduleRef = await builder.compile();
  const app = configureApp(moduleRef.createNestApplication<INestApplication<Server>>());
  await app.init();

  return {
    server: app.getHttpServer(),
    knex: database.knex,
    clock,
    get: (type) => app.get(type),
    async close(): Promise<void> {
      await app.close();
      await database.destroy();
    },
  };
}
