import type { ChangeEntry } from '../value-objects/change-entry.value-object';
import { initialSummary } from './initial-summary';

const GONE: ChangeEntry = { field: 'availability', from: 'LISTED', to: 'NOT_LISTED' };
const BACK: ChangeEntry = { field: 'availability', from: 'NOT_LISTED', to: 'LISTED' };
const PRICE: ChangeEntry = { field: 'price', from: '$39/mo', to: '$29/mo' };
const TITLE: ChangeEntry = { field: 'title', from: 'Acme CRM', to: 'Acme CRM 2' };

describe('initialSummary (R6.1, R6.2)', () => {
  describe('the four rows of R6.1', () => {
    it('row 1: no change needs no summary', () => {
      expect(initialSummary([])).toEqual({ summaryStatus: 'NOT_NEEDED', summary: null });
    });

    it('row 2: only an availability entry to NOT_LISTED has a constant sentence', () => {
      expect(initialSummary([GONE])).toEqual({
        summaryStatus: 'READY',
        summary: 'The listing is no longer available at the source.',
      });
    });

    it('row 3: only an availability entry to LISTED has a constant sentence', () => {
      expect(initialSummary([BACK])).toEqual({
        summaryStatus: 'READY',
        summary: 'The listing is available at the source again.',
      });
    });

    it('row 4: a listing field entry waits for the LLM', () => {
      expect(initialSummary([PRICE])).toEqual({ summaryStatus: 'PENDING', summary: null });
    });
  });

  describe('row 4 with other change lists', () => {
    it.each<[string, ChangeEntry[]]>([
      ['each listing field', [TITLE]],
      ['a tagline entry', [{ field: 'tagline', from: 'a', to: 'b' }]],
      ['a description entry', [{ field: 'description', from: 'a', to: 'b' }]],
      ['two listing field entries', [TITLE, PRICE]],
      ['a listing that comes back with a new price', [BACK, PRICE]],
      ['a listing field entry before the availability entry', [PRICE, BACK]],
    ])('%s', (_name, changes) => {
      expect(initialSummary(changes)).toEqual({ summaryStatus: 'PENDING', summary: null });
    });
  });
});
