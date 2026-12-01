import { randomUUID } from 'node:crypto';
import knex, { type Knex } from 'knex';
import { buildKnexConfig } from '../../../src/infra/data/knex/knex-config';
import '../../../src/infra/data/knex/knex.tables';
import { ADMIN_URL_VARIABLE } from './test-globals';

export interface TestDatabase {
  /** The address of this database, for a `DATABASE_URL` value. */
  readonly url: string;
  readonly knex: Knex;
  /** Closes the connections and removes the database. */
  destroy(): Promise<void>;
}

export interface TestDatabaseOptions {
  /** Apply all migrations. The default is `true`. */
  readonly migrate?: boolean;
}

function adminUrl(): string {
  const url = process.env[ADMIN_URL_VARIABLE];
  if (url === undefined) {
    throw new Error(`${ADMIN_URL_VARIABLE} is not set. Run this test with the integration config.`);
  }
  return url;
}

/**
 * Makes a new, empty database in the test container.
 * Thus the test files do not share rows.
 */
export async function createTestDatabase(options: TestDatabaseOptions = {}): Promise<TestDatabase> {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const admin = knex({ client: 'pg', connection: adminUrl() });
  try {
    await admin.raw('CREATE DATABASE ??', [name]);
  } finally {
    await admin.destroy();
  }

  const url = new URL(adminUrl());
  url.pathname = `/${name}`;
  const db = knex(buildKnexConfig(url.toString()));
  if (options.migrate ?? true) {
    await db.migrate.latest();
  }

  return {
    url: url.toString(),
    knex: db,
    async destroy(): Promise<void> {
      await db.destroy();
      const cleanup = knex({ client: 'pg', connection: adminUrl() });
      try {
        await cleanup.raw('DROP DATABASE IF EXISTS ??', [name]);
      } finally {
        await cleanup.destroy();
      }
    },
  };
}
