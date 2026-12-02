import { ChangeField } from './enums';
import { RECENT_CHANGES_PERIOD_MS, recentChanges, recentChangesSince } from './recent-changes';

const NOW = new Date('2026-09-10T12:00:00.000Z');
const at = (iso: string): Date => new Date(iso);

describe('recentChangesSince (R8.9)', () => {
  it('is the time of the request minus 24 hours', () => {
    expect(recentChangesSince(NOW)).toEqual(at('2026-09-09T12:00:00.000Z'));
    expect(RECENT_CHANGES_PERIOD_MS).toBe(24 * 60 * 60 * 1000);
  });
});

describe('recentChanges (R8.9, R8.9a)', () => {
  it('gives no fields and no last change time for a period with no change', () => {
    expect(recentChanges(NOW, [])).toEqual({
      since: at('2026-09-09T12:00:00.000Z'),
      changeCount: 0,
      lastChangedAt: null,
      fields: [],
    });
  });

  it('gives the oldest from, the newest to and the count of each field', () => {
    const result = recentChanges(NOW, [
      {
        fetchedAt: at('2026-09-10T08:00:00.000Z'),
        changes: [{ field: ChangeField.PRICE, from: '$39/mo', to: '$35/mo' }],
      },
      {
        fetchedAt: at('2026-09-10T10:00:00.000Z'),
        changes: [
          { field: ChangeField.TAGLINE, from: 'Simple CRM', to: 'CRM for teams' },
          { field: ChangeField.PRICE, from: '$35/mo', to: '$29/mo' },
        ],
      },
    ]);

    expect(result.changeCount).toBe(2);
    expect(result.lastChangedAt).toEqual(at('2026-09-10T10:00:00.000Z'));
    expect(result.fields).toEqual([
      { field: ChangeField.TAGLINE, from: 'Simple CRM', to: 'CRM for teams', changeCount: 1 },
      { field: ChangeField.PRICE, from: '$39/mo', to: '$29/mo', changeCount: 2 },
    ]);
  });

  it('accepts the snapshots in any order and uses fetchedAt for oldest and newest', () => {
    const result = recentChanges(NOW, [
      {
        fetchedAt: at('2026-09-10T10:00:00.000Z'),
        changes: [{ field: ChangeField.PRICE, from: '$35/mo', to: '$29/mo' }],
      },
      {
        fetchedAt: at('2026-09-10T08:00:00.000Z'),
        changes: [{ field: ChangeField.PRICE, from: '$39/mo', to: '$35/mo' }],
      },
    ]);

    expect(result.fields).toEqual([
      { field: ChangeField.PRICE, from: '$39/mo', to: '$29/mo', changeCount: 2 },
    ]);
    expect(result.lastChangedAt).toEqual(at('2026-09-10T10:00:00.000Z'));
  });

  it('keeps a field whose value came back to the start, with its count', () => {
    const result = recentChanges(NOW, [
      {
        fetchedAt: at('2026-09-10T08:00:00.000Z'),
        changes: [{ field: ChangeField.AVAILABILITY, from: 'LISTED', to: 'NOT_LISTED' }],
      },
      {
        fetchedAt: at('2026-09-10T09:00:00.000Z'),
        changes: [{ field: ChangeField.AVAILABILITY, from: 'NOT_LISTED', to: 'LISTED' }],
      },
    ]);

    expect(result.fields).toEqual([
      { field: ChangeField.AVAILABILITY, from: 'LISTED', to: 'LISTED', changeCount: 2 },
    ]);
  });

  it('orders the fields as title, tagline, price, description, availability', () => {
    const result = recentChanges(NOW, [
      {
        fetchedAt: at('2026-09-10T08:00:00.000Z'),
        changes: [
          { field: ChangeField.AVAILABILITY, from: 'NOT_LISTED', to: 'LISTED' },
          { field: ChangeField.DESCRIPTION, from: 'a', to: 'b' },
          { field: ChangeField.PRICE, from: 'Free', to: '$9/mo' },
          { field: ChangeField.TAGLINE, from: 'c', to: 'd' },
          { field: ChangeField.TITLE, from: 'e', to: 'f' },
        ],
      },
    ]);

    expect(result.fields.map((entry) => entry.field)).toEqual([
      ChangeField.TITLE,
      ChangeField.TAGLINE,
      ChangeField.PRICE,
      ChangeField.DESCRIPTION,
      ChangeField.AVAILABILITY,
    ]);
  });
});
