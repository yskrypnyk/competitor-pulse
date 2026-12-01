import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../../test/utils/database/test-database';
import type { NewCompetitor } from '../../../../../domain/value-objects/new-competitor.value-object';
import { addCompetitor } from './add-competitor';
import { listCompetitors } from './list-competitors';

const T0 = new Date('2026-09-10T12:00:00.000Z');

const newCompetitor = (publicId: string, time = T0): NewCompetitor => ({
  publicId,
  state: 'ACTIVE',
  createdAt: time,
  dueAt: time,
});

describe('listCompetitors', () => {
  let database: TestDatabase;
  let services: { knex: Knex };

  beforeAll(async () => {
    database = await createTestDatabase();
    services = { knex: database.knex };
  });

  afterAll(async () => {
    await database.destroy();
  });

  beforeEach(async () => {
    await database.knex('competitors').delete();
  });

  it('gives an empty list when no competitor exists', async () => {
    expect(await listCompetitors(services)).toEqual([]);
  });

  it('gives the competitors in the order of the character codes of their public ids', async () => {
    for (const id of ['b', 'a_b', 'ab', 'a.b', '0', 'a-b', 'a']) {
      await addCompetitor(services, { competitor: newCompetitor(id) });
    }

    const competitors = await listCompetitors(services);

    expect(competitors.map((competitor) => competitor.publicId)).toEqual([
      '0',
      'a',
      'a-b',
      'a.b',
      'a_b',
      'ab',
      'b',
    ]);
  });
});
