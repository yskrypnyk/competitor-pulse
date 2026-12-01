import { parsePrice } from '../listing/parse-price';
import type { Listing } from '../value-objects/listing.value-object';
import type { PollResult } from '../value-objects/poll-result.value-object';
import { decideChange } from './decide-change';

const listing = (fields: Partial<Record<keyof Listing, string>> = {}): Listing => ({
  title: fields.title ?? 'Acme CRM',
  tagline: fields.tagline ?? 'Simple CRM for small teams',
  price: parsePrice(fields.price ?? '$39/mo'),
  description: fields.description ?? 'Track leads and deals in one place.',
});

const ok = (fields: Partial<Record<keyof Listing, string>> = {}): PollResult => ({
  status: 'OK',
  listing: listing(fields),
});
const NOT_LISTED: PollResult = { status: 'NOT_LISTED' };
const INCOMPLETE: PollResult = {
  status: 'INCOMPLETE',
  listing: { title: 'A new title', tagline: null, price: parsePrice('$1/mo'), description: null },
};
const FAILED: PollResult = { status: 'FAILED', error: 'TIMEOUT' };

const LAST = listing();

describe('decideChange (R5.1 to R5.5)', () => {
  describe('the eight rows of R5.1', () => {
    it('row 1: no last listing, OK. The first listing is not a change', () => {
      const poll = listing();

      const decision = decideChange(null, null, { status: 'OK', listing: poll });

      expect(decision).toEqual({
        changed: false,
        firstListing: true,
        changes: [],
        lastListing: poll,
        lastListingReplaced: true,
        listed: true,
      });
      expect(decision.lastListing).toBe(poll);
    });

    it('row 2: no last listing, NOT_LISTED. No change of state', () => {
      expect(decideChange(null, null, NOT_LISTED)).toEqual({
        changed: false,
        firstListing: false,
        changes: [],
        lastListing: null,
        lastListingReplaced: false,
        listed: null,
      });
    });

    it('row 3: listed, OK with four equal fields. No change of state', () => {
      const decision = decideChange(LAST, true, ok());

      expect(decision).toEqual({
        changed: false,
        firstListing: false,
        changes: [],
        lastListing: LAST,
        lastListingReplaced: false,
        listed: true,
      });
      expect(decision.lastListing).toBe(LAST);
    });

    it('row 4: listed, OK with one field that is not equal. One entry, a new last listing', () => {
      const poll = listing({ price: '$29/mo' });

      const decision = decideChange(LAST, true, { status: 'OK', listing: poll });

      expect(decision).toEqual({
        changed: true,
        firstListing: false,
        changes: [{ field: 'price', from: '$39/mo', to: '$29/mo' }],
        lastListing: poll,
        lastListingReplaced: true,
        listed: true,
      });
      expect(decision.lastListing).toBe(poll);
    });

    it('row 5: listed, NOT_LISTED. One availability entry, the last listing stays', () => {
      const decision = decideChange(LAST, true, NOT_LISTED);

      expect(decision).toEqual({
        changed: true,
        firstListing: false,
        changes: [{ field: 'availability', from: 'LISTED', to: 'NOT_LISTED' }],
        lastListing: LAST,
        lastListingReplaced: false,
        listed: false,
      });
      expect(decision.lastListing).toBe(LAST);
    });

    it('row 6: not listed, NOT_LISTED again. No change of state', () => {
      expect(decideChange(LAST, false, NOT_LISTED)).toEqual({
        changed: false,
        firstListing: false,
        changes: [],
        lastListing: LAST,
        lastListingReplaced: false,
        listed: false,
      });
    });

    it('row 7: not listed, OK. An availability entry, and one entry for each field that is not equal', () => {
      const poll = listing({ price: '$29/mo' });

      const decision = decideChange(LAST, false, { status: 'OK', listing: poll });

      expect(decision).toEqual({
        changed: true,
        firstListing: false,
        changes: [
          { field: 'availability', from: 'NOT_LISTED', to: 'LISTED' },
          { field: 'price', from: '$39/mo', to: '$29/mo' },
        ],
        lastListing: poll,
        lastListingReplaced: true,
        listed: true,
      });
    });

    describe('row 8: INCOMPLETE or FAILED. No change of state, with each last listing and listed flag', () => {
      it.each([
        ['INCOMPLETE', INCOMPLETE],
        ['FAILED', FAILED],
      ])('%s', (_name, poll) => {
        const states: [Listing | null, boolean | null][] = [
          [null, null],
          [LAST, true],
          [LAST, false],
        ];
        for (const [lastListing, listed] of states) {
          expect(decideChange(lastListing, listed, poll)).toEqual({
            changed: false,
            firstListing: false,
            changes: [],
            lastListing,
            lastListingReplaced: false,
            listed,
          });
        }
      });
    });
  });

  describe('the change list (R5.3)', () => {
    it('has one entry for each of the four fields, in a constant order', () => {
      const poll = ok({
        description: 'A new description.',
        price: '$49/mo',
        tagline: 'A new tagline',
        title: 'Acme CRM 2',
      });

      expect(decideChange(LAST, true, poll).changes).toEqual([
        { field: 'title', from: 'Acme CRM', to: 'Acme CRM 2' },
        { field: 'tagline', from: 'Simple CRM for small teams', to: 'A new tagline' },
        { field: 'price', from: '$39/mo', to: '$49/mo' },
        {
          field: 'description',
          from: 'Track leads and deals in one place.',
          to: 'A new description.',
        },
      ]);
    });

    it('has two entries for a change in two fields', () => {
      const poll = ok({ title: 'Acme CRM Pro', description: 'More deals.' });

      expect(decideChange(LAST, true, poll).changes).toEqual([
        { field: 'title', from: 'Acme CRM', to: 'Acme CRM Pro' },
        { field: 'description', from: 'Track leads and deals in one place.', to: 'More deals.' },
      ]);
    });

    it('uses the price text of R4.8 for from and to, not the text of the source', () => {
      const last = listing({ price: 'USD 39.00 per month' });
      const poll = ok({ price: 'usd 1,299.5 per seat per year' });

      expect(decideChange(last, true, poll).changes).toEqual([
        { field: 'price', from: '$39/mo', to: '$1299.50/seat/yr' },
      ]);
    });

    it.each([
      ['a parsed price to a free price', '$39/mo', '$0/mo', '$39/mo', 'Free'],
      ['a free price to a parsed price', 'Free forever', '€19.50/yr', 'Free', '€19.50/yr'],
      [
        'a parsed price to a price that is not parsed',
        '$39/mo',
        'Contact us',
        '$39/mo',
        'Contact us',
      ],
      [
        'a price for the team to a price for each seat',
        '$39/mo',
        '$39/seat/mo',
        '$39/mo',
        '$39/seat/mo',
      ],
      [
        'two prices that are not parsed',
        'Contact us',
        'Contact sales',
        'Contact us',
        'Contact sales',
      ],
    ])('%s', (_name, lastPrice, pollPrice, from, to) => {
      const decision = decideChange(listing({ price: lastPrice }), true, ok({ price: pollPrice }));

      expect(decision.changes).toEqual([{ field: 'price', from, to }]);
    });

    it('keeps the uppercase and lowercase letters of the source in from and to (R4.11)', () => {
      const poll = ok({ title: 'ACME Crm Pro' });

      expect(decideChange(LAST, true, poll).changes).toEqual([
        { field: 'title', from: 'Acme CRM', to: 'ACME Crm Pro' },
      ]);
    });
  });

  describe('differences that are not a change (R4.12, R5.4)', () => {
    it.each([
      [
        'uppercase and lowercase only, in the three texts',
        {
          title: 'ACME CRM',
          tagline: 'simple crm for small teams',
          description: 'TRACK LEADS AND DEALS IN ONE PLACE.',
        },
      ],
      ['a different format of the same price', { price: 'USD 39 per month' }],
      ['the two differences together', { title: 'acme crm', price: 'usd39.00 / month' }],
    ])('%s: the last listing stays, so the snapshot shows its values', (_name, fields) => {
      const decision = decideChange(LAST, true, ok(fields));

      expect(decision.changed).toBe(false);
      expect(decision.changes).toEqual([]);
      expect(decision.lastListingReplaced).toBe(false);
      expect(decision.lastListing).toBe(LAST);
    });

    it('R5.4a: the last listing keeps `$29/mo` when the poll gets `USD 29 per month`', () => {
      const last = listing({ price: '$29/mo' });

      const decision = decideChange(last, true, ok({ price: 'USD 29 per month' }));

      expect(decision.lastListing?.price.originalText).toBe('$29/mo');
    });

    it('two free prices in different formats are not a change', () => {
      const decision = decideChange(listing({ price: 'Free' }), true, ok({ price: '$0/mo' }));

      expect(decision.changed).toBe(false);
    });
  });

  describe('the comparison is with the last listing, not with the snapshot before (R5.2)', () => {
    it('reports the change after INCOMPLETE and FAILED polls, one time', () => {
      // Poll 1 is INCOMPLETE and poll 2 is FAILED: the state stays.
      const afterIncomplete = decideChange(LAST, true, INCOMPLETE);
      const afterFailed = decideChange(afterIncomplete.lastListing, afterIncomplete.listed, FAILED);
      // Poll 3 has a new price.
      const changedPoll = decideChange(
        afterFailed.lastListing,
        afterFailed.listed,
        ok({ price: '$29/mo' }),
      );
      // Poll 4 has the same new price.
      const samePoll = decideChange(
        changedPoll.lastListing,
        changedPoll.listed,
        ok({ price: '$29/mo' }),
      );

      expect(changedPoll.changes).toEqual([{ field: 'price', from: '$39/mo', to: '$29/mo' }]);
      expect(samePoll.changed).toBe(false);
    });

    it('a listing that goes and comes back with the same fields has an availability entry only', () => {
      const gone = decideChange(LAST, true, NOT_LISTED);
      const stillGone = decideChange(gone.lastListing, gone.listed, NOT_LISTED);
      const back = decideChange(stillGone.lastListing, stillGone.listed, ok({ title: 'ACME CRM' }));

      expect(stillGone.changed).toBe(false);
      expect(back).toEqual({
        changed: true,
        firstListing: false,
        changes: [{ field: 'availability', from: 'NOT_LISTED', to: 'LISTED' }],
        lastListing: LAST,
        lastListingReplaced: false,
        listed: true,
      });
      expect(back.lastListing).toBe(LAST);
    });

    it('a listing that comes back compares its fields with the last listing from before', () => {
      const gone = decideChange(LAST, true, NOT_LISTED);
      const back = decideChange(
        gone.lastListing,
        gone.listed,
        ok({ price: '$29/mo', title: 'Acme CRM 2' }),
      );

      expect(back.changes).toEqual([
        { field: 'availability', from: 'NOT_LISTED', to: 'LISTED' },
        { field: 'title', from: 'Acme CRM', to: 'Acme CRM 2' },
        { field: 'price', from: '$39/mo', to: '$29/mo' },
      ]);
    });

    it('a first listing after NOT_LISTED polls is still the first listing, with no change', () => {
      const first = decideChange(null, null, NOT_LISTED);
      const second = decideChange(first.lastListing, first.listed, ok());

      expect(second.firstListing).toBe(true);
      expect(second.changed).toBe(false);
      expect(second.listed).toBe(true);
    });
  });

  describe('firstListing (R5.5)', () => {
    it('is true for row 1 only', () => {
      const decisions = [
        decideChange(null, null, ok()),
        decideChange(null, null, NOT_LISTED),
        decideChange(LAST, true, ok()),
        decideChange(LAST, true, ok({ price: '$29/mo' })),
        decideChange(LAST, true, NOT_LISTED),
        decideChange(LAST, false, NOT_LISTED),
        decideChange(LAST, false, ok()),
        decideChange(LAST, true, INCOMPLETE),
        decideChange(null, null, INCOMPLETE),
        decideChange(null, null, FAILED),
      ];

      expect(decisions.map((decision) => decision.firstListing)).toEqual([
        true,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
      ]);
    });
  });
});
