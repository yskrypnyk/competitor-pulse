import type { Knex } from 'knex';
import {
  createTestDatabase,
  type TestDatabase,
} from '../../../../../test/utils/database/test-database';
import type { NewCompetitor } from '../../../../domain/interfaces/competitor-repository.interface';
import { addCompetitor, listCompetitors, removeCompetitor } from './competitor.dal';

const T0 = new Date('2026-09-10T12:00:00.000Z');
const T1 = new Date('2026-09-10T12:05:00.000Z');

const newCompetitor = (publicId: string, time = T0): NewCompetitor => ({
  publicId,
  state: 'ACTIVE',
  createdAt: time,
  dueAt: time,
});

describe('competitor DAL', () => {
  let database: TestDatabase;
  let db: Knex;

  beforeAll(async () => {
    database = await createTestDatabase();
    db = database.knex;
  });

  afterAll(async () => {
    await database.destroy();
  });

  beforeEach(async () => {
    await database.knex('competitors').delete();
  });

  describe('addCompetitor', () => {
    it('stores the competitor and gives the entity with a new internal identity', async () => {
      const competitor = await addCompetitor(db, newCompetitor('acme-crm'));

      expect(competitor).toEqual({
        internalId: competitor?.internalId,
        publicId: 'acme-crm',
        state: 'ACTIVE',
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
      const first = await addCompetitor(db, newCompetitor('acme-crm', T0));

      const second = await addCompetitor(db, newCompetitor('acme-crm', T1));

      expect(second).toBeNull();
      expect(await listCompetitors(db)).toEqual([first]);
    });

    it('stores one row for many calls at the same time', async () => {
      const results = await Promise.all(
        Array.from({ length: 20 }, () => addCompetitor(db, newCompetitor('acme-crm'))),
      );

      expect(results.filter((result) => result !== null)).toHaveLength(1);
      expect(await database.knex('competitors').pluck('public_id')).toEqual(['acme-crm']);
    });
  });

  describe('listCompetitors', () => {
    it('gives an empty list when no competitor exists', async () => {
      expect(await listCompetitors(db)).toEqual([]);
    });

    it('gives the competitors in the order of the character codes of their public ids', async () => {
      for (const id of ['b', 'a_b', 'ab', 'a.b', '0', 'a-b', 'a']) {
        await addCompetitor(db, newCompetitor(id));
      }

      const competitors = await listCompetitors(db);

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
    it('removes the competitor and gives true', async () => {
      await addCompetitor(db, newCompetitor('acme-crm'));
      const kept = await addCompetitor(db, newCompetitor('globex-crm'));

      expect(await removeCompetitor(db, 'acme-crm')).toBe(true);
      expect(await listCompetitors(db)).toEqual([kept]);
    });

    it('gives false for a public id that does not exist, and removes nothing', async () => {
      const kept = await addCompetitor(db, newCompetitor('acme-crm'));

      expect(await removeCompetitor(db, 'globex-crm')).toBe(false);
      expect(await listCompetitors(db)).toEqual([kept]);
    });

    it('does not remove by the internal identity', async () => {
      const competitor = await addCompetitor(db, newCompetitor('acme-crm'));

      expect(await removeCompetitor(db, competitor?.internalId ?? '')).toBe(false);
    });

    it('gives a new internal identity when a removed public id comes back (R1.21)', async () => {
      const first = await addCompetitor(db, newCompetitor('acme-crm'));
      await removeCompetitor(db, 'acme-crm');

      const second = await addCompetitor(db, newCompetitor('acme-crm'));

      expect(second?.internalId).not.toBe(first?.internalId);
    });
  });
});
