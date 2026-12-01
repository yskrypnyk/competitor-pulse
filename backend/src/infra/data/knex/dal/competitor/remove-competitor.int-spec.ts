import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../../test/utils/database/test-database';
import type { NewCompetitor } from '../../../../../domain/value-objects/new-competitor.value-object';
import { addCompetitor } from './add-competitor';
import { listCompetitors } from './list-competitors';
import { removeCompetitor } from './remove-competitor';

const T0 = new Date('2026-09-10T12:00:00.000Z');

const newCompetitor = (publicId: string, time = T0): NewCompetitor => ({
  publicId,
  state: 'ACTIVE',
  createdAt: time,
  dueAt: time,
});

describe('removeCompetitor', () => {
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

  it('removes the competitor and gives true', async () => {
    await addCompetitor(services, { competitor: newCompetitor('acme-crm') });
    const kept = await addCompetitor(services, { competitor: newCompetitor('globex-crm') });

    expect(await removeCompetitor(services, { publicId: 'acme-crm' })).toBe(true);
    expect(await listCompetitors(services)).toEqual([kept]);
  });

  it('gives false for a public id that does not exist, and removes nothing', async () => {
    const kept = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });

    expect(await removeCompetitor(services, { publicId: 'globex-crm' })).toBe(false);
    expect(await listCompetitors(services)).toEqual([kept]);
  });

  it('does not remove by the internal identity', async () => {
    const competitor = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });

    const removed = await removeCompetitor(services, { publicId: competitor?.internalId ?? '' });

    expect(removed).toBe(false);
  });

  it('gives a new internal identity when a removed public id comes back (R1.21)', async () => {
    const first = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });
    await removeCompetitor(services, { publicId: 'acme-crm' });

    const second = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });

    expect(second?.internalId).not.toBe(first?.internalId);
  });
});
