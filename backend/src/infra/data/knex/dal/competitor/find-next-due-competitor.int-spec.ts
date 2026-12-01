import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../../test/utils/database/test-database';
import { findNextDueCompetitor } from './find-next-due-competitor';

const NOW = new Date('2026-09-10T12:00:00.000Z');
const before = (seconds: number): Date => new Date(NOW.getTime() - seconds * 1000);

describe('findNextDueCompetitor (R2.2, R2.3, R2.10)', () => {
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

  const track = async (
    publicId: string,
    dueAt: Date,
    state: 'ACTIVE' | 'PAUSED' = 'ACTIVE',
  ): Promise<string> => {
    const [row] = await database
      .knex('competitors')
      .insert({ public_id: publicId, state, created_at: before(3600), due_at: dueAt })
      .returning('id');
    return row?.id ?? '';
  };
  const next = async (inProgress: string[] = []): Promise<string | undefined> =>
    (await findNextDueCompetitor(services, { now: NOW, inProgress }))?.publicId;

  it('gives null when the system tracks no competitor', async () => {
    expect(await findNextDueCompetitor(services, { now: NOW, inProgress: [] })).toBeNull();
  });

  it('gives the competitor with the earliest due time', async () => {
    await track('late', before(10));
    await track('earliest', before(30));
    await track('middle', before(20));

    expect(await next()).toBe('earliest');
  });

  it('gives a competitor whose due time is the current time', async () => {
    await track('acme-crm', NOW);

    expect(await next()).toBe('acme-crm');
  });

  it('gives no competitor whose due time is later than the current time', async () => {
    await track('acme-crm', new Date(NOW.getTime() + 1));

    expect(await next()).toBeUndefined();
  });

  it('gives no PAUSED competitor', async () => {
    await track('paused-crm', before(30), 'PAUSED');
    await track('acme-crm', before(10));

    expect(await next()).toBe('acme-crm');
  });

  it('gives no competitor that has a poll in progress', async () => {
    const earliest = await track('earliest', before(30));
    const middle = await track('middle', before(20));
    await track('late', before(10));

    expect(await next([earliest])).toBe('middle');
    expect(await next([earliest, middle])).toBe('late');
  });

  it('gives the full competitor entity', async () => {
    const internalId = await track('acme-crm', before(30));

    expect(await findNextDueCompetitor(services, { now: NOW, inProgress: [] })).toMatchObject({
      internalId,
      publicId: 'acme-crm',
      state: 'ACTIVE',
      dueAt: before(30),
    });
  });
});
