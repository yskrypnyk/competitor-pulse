import path from 'node:path';
import type { Knex } from 'knex';

/**
 * The migrations folder, next to this file.
 * The path is the same for the TypeScript files and for the compiled files in `dist`.
 */
const MIGRATIONS_DIRECTORY = path.join(__dirname, 'migrations');

/**
 * The Knex configuration of the backend, the migrations and the tests.
 * Knex loads the migration files that have the extension of this file:
 * `.ts` with ts-node or Jest, `.js` for the compiled files. Thus Knex does not load a
 * test file or a type file as a migration.
 */
export function buildKnexConfig(databaseUrl: string): Knex.Config {
  return {
    client: 'pg',
    connection: databaseUrl,
    pool: { min: 0, max: 10 },
    migrations: {
      directory: MIGRATIONS_DIRECTORY,
      loadExtensions: [path.extname(__filename)],
    },
  };
}
