import { toCompetitor, toCompetitorInsert } from './competitor.mapper';

const T0 = new Date('2026-09-10T11:00:00.000Z');
const T1 = new Date('2026-09-10T12:00:00.000Z');

describe('competitor mapper', () => {
  it('makes the entity of a new row', () => {
    expect(
      toCompetitor({
        id: '0b0e5a0c-1f0e-4a57-9d5c-3f1f6f3f2a11',
        public_id: 'acme-crm',
        state: 'ACTIVE',
        created_at: T0,
        due_at: T0,
        last_listing_id: null,
        listed: null,
        last_polled_at: null,
        last_status: null,
        last_changed_at: null,
      }),
    ).toEqual({
      internalId: '0b0e5a0c-1f0e-4a57-9d5c-3f1f6f3f2a11',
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
  });

  it('makes the entity of a row with polls', () => {
    expect(
      toCompetitor({
        id: '0b0e5a0c-1f0e-4a57-9d5c-3f1f6f3f2a11',
        public_id: 'acme-crm',
        state: 'PAUSED',
        created_at: T0,
        due_at: T1,
        last_listing_id: '42',
        listed: false,
        last_polled_at: T1,
        last_status: 'NOT_LISTED',
        last_changed_at: T1,
      }),
    ).toEqual({
      internalId: '0b0e5a0c-1f0e-4a57-9d5c-3f1f6f3f2a11',
      publicId: 'acme-crm',
      state: 'PAUSED',
      createdAt: T0,
      dueAt: T1,
      lastListingId: '42',
      listed: false,
      lastPolledAt: T1,
      lastStatus: 'NOT_LISTED',
      lastChangedAt: T1,
    });
  });

  it('makes the insert values of a new competitor, with no internal identity', () => {
    expect(
      toCompetitorInsert({ publicId: 'acme-crm', state: 'ACTIVE', createdAt: T0, dueAt: T1 }),
    ).toEqual({ public_id: 'acme-crm', state: 'ACTIVE', created_at: T0, due_at: T1 });
  });
});
