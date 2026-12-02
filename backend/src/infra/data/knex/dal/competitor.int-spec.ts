import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/utils/database/test-database';
import type { NewCompetitor } from '../../../../domain/value-objects';
import {
  addCompetitor,
  listCompetitors,
  findNextDueCompetitor,
  removeCompetitor,
} from './competitor';

const T0 = new Date('2026-09-10T12:00:00.000Z');

const newCompetitor = (publicId: string, time = T0): NewCompetitor => ({
  publicId,
  createdAt: time,
  dueAt: time,
});
const T1 = new Date('2026-09-10T12:05:00.000Z');

describe('addCompetitor', () => {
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

  it('stores the competitor and gives the entity with a new internal identity', async () => {
    const competitor = await addCompetitor(services, { competitor: newCompetitor('acme-crm') });

    expect(competitor).toEqual({
      internalId: competitor?.internalId,
      publicId: 'acme-crm',
      createdAt: T0,
      dueAt: T0,
      lastListingId: null,
      listed: null,
      lastPolledAt: null,
      lastStatus: null,
      lastChangedAt: null,
    });
    expect(competitor?.internalId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await database.knex('competitors').pluck('id')).toEqual([competitor?.internalId]);
  });

  it('gives null for a public id that exists, and does not change the stored row', async () => {
    const first = await addCompetitor(services, { competitor: newCompetitor('acme-crm', T0) });

    const second = await addCompetitor(services, { competitor: newCompetitor('acme-crm', T1) });

    expect(second).toBeNull();
    expect(await listCompetitors(services)).toEqual([first]);
  });

  it('stores one row for many calls at the same time', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        addCompetitor(services, { competitor: newCompetitor('acme-crm') }),
      ),
    );

    expect(results.filter((result) => result !== null)).toHaveLength(1);
    expect(await database.knex('competitors').pluck('public_id')).toEqual(['acme-crm']);
  });

  it('works in a transaction, and stores nothing when the transaction does not commit', async () => {
    const transaction = await database.knex.transaction();
    const competitor = await addCompetitor(
      { knex: transaction },
      { competitor: newCompetitor('acme-crm') },
    );
    await transaction.rollback();

    expect(competitor?.publicId).toBe('acme-crm');
    expect(await listCompetitors(services)).toEqual([]);
  });
});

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

  const track = async (publicId: string, dueAt: Date): Promise<string> => {
    const [row] = await database
      .knex('competitors')
      .insert({ public_id: publicId, created_at: before(3600), due_at: dueAt })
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
      dueAt: before(30),
    });
  });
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
