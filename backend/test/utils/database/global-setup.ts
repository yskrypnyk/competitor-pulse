import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { ADMIN_URL_VARIABLE, POSTGRES_IMAGE, testGlobals } from './test-globals';

/**
 * Starts one PostgreSQL container for the full integration run.
 * Each test file makes its own database in it (see `test-database.ts`).
 */
export default async function globalSetup(): Promise<void> {
  const container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
  testGlobals.postgresContainer = container;
  // Jest starts the test workers after this function, so they get this variable.
  process.env[ADMIN_URL_VARIABLE] = container.getConnectionUri();
}
