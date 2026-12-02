import { describe, expect, it } from 'vitest';

import { summaryText, type SummaryTextInput } from './summaryText';

const base: SummaryTextInput = {
  status: 'OK',
  error: null,
  firstListing: false,
  summary: null,
  summaryStatus: 'NOT_NEEDED',
  summaryError: null,
};

describe('summaryText (R9.7)', () => {
  it('gives the summary value for READY', () => {
    expect(
      summaryText({
        ...base,
        summaryStatus: 'READY',
        summary: 'Price dropped from $39/mo to $29/mo.',
      }),
    ).toBe('Price dropped from $39/mo to $29/mo.');
  });

  it('gives the text for PENDING', () => {
    expect(summaryText({ ...base, summaryStatus: 'PENDING' })).toBe('Summary in progress.');
  });

  it.each([
    ['TIMEOUT', 'No summary: the AI did not answer in time.'],
    ['ERROR', 'No summary: the AI request failed.'],
    ['INVALID_RESPONSE', 'No summary: the AI answer was not usable.'],
  ] as const)('gives the text for FAILED with summaryError %s', (summaryError, text) => {
    expect(summaryText({ ...base, summaryStatus: 'FAILED', summaryError })).toBe(text);
  });

  it('gives the text for CAP_REACHED', () => {
    expect(summaryText({ ...base, summaryStatus: 'CAP_REACHED' })).toBe(
      'No summary: the daily AI limit was reached.',
    );
  });

  it('gives the text for NOT_NEEDED with firstListing true', () => {
    expect(summaryText({ ...base, firstListing: true })).toBe(
      'No summary: this is the first listing.',
    );
  });

  it.each(['OK', 'NOT_LISTED'] as const)(
    'gives the text for NOT_NEEDED, status %s, firstListing false',
    (status) => {
      expect(summaryText({ ...base, status })).toBe('No summary: nothing changed.');
    },
  );

  it('gives the text for NOT_NEEDED with status INCOMPLETE', () => {
    expect(summaryText({ ...base, status: 'INCOMPLETE' })).toBe(
      'No summary: the source sent an incomplete listing.',
    );
  });

  it('gives the text for NOT_NEEDED with status FAILED, with the error of the poll', () => {
    expect(summaryText({ ...base, status: 'FAILED', error: 'HTTP_ERROR' })).toBe(
      'No summary: the poll failed (HTTP_ERROR).',
    );
  });
});
