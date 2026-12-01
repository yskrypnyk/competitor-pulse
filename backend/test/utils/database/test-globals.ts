import type { StartedPostgreSqlContainer } from '@testcontainers/postgresql';

/** The same PostgreSQL version as the `db` service in `docker-compose.yml`. */
export const POSTGRES_IMAGE = 'postgres:17-alpine';

/** The global setup puts the address of the container into this variable for the test workers. */
export const ADMIN_URL_VARIABLE = 'TEST_DATABASE_ADMIN_URL';

interface TestGlobals {
  postgresContainer?: StartedPostgreSqlContainer | undefined;
}

/**
 * State that the global setup gives to the global teardown.
 * Jest loads the two files in one process, so they share this module.
 */
export const testGlobals: TestGlobals = {};
