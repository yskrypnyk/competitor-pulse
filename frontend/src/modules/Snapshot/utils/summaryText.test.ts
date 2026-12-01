import { describe, expect, it } from 'vitest';

import { PollStatus } from '../../Competitor';
import { PollError } from '../enums/PollError';
import { SummaryError } from '../enums/SummaryError';
import { SummaryStatus } from '../enums/SummaryStatus';
import { summaryText, type SummaryTextInput } from './summaryText';

const base: SummaryTextInput = {
  status: PollStatus.OK,
  error: null,
  firstListing: false,
  summary: null,
  summaryStatus: SummaryStatus.NOT_NEEDED,
  summaryError: null,
};

describe('summaryText (R9.7)', () => {
  it('gives the summary value for READY', () => {
    expect(
      summaryText({
        ...base,
        summaryStatus: SummaryStatus.READY,
        summary: 'Price dropped from $39/mo to $29/mo.',
      }),
    ).toBe('Price dropped from $39/mo to $29/mo.');
  });

  it('gives the text for PENDING', () => {
    expect(summaryText({ ...base, summaryStatus: SummaryStatus.PENDING })).toBe(
      'Summary in progress.',
    );
  });

  it.each([
    [SummaryError.TIMEOUT, 'No summary: the AI did not answer in time.'],
    [SummaryError.ERROR, 'No summary: the AI request failed.'],
    [SummaryError.INVALID_RESPONSE, 'No summary: the AI answer was not usable.'],
  ])('gives the text for FAILED with summaryError %s', (summaryError, text) => {
    expect(summaryText({ ...base, summaryStatus: SummaryStatus.FAILED, summaryError })).toBe(text);
  });

  it('gives the text for CAP_REACHED', () => {
    expect(summaryText({ ...base, summaryStatus: SummaryStatus.CAP_REACHED })).toBe(
      'Daily AI limit reached. The system writes the summary when calls are available.',
    );
  });

  it('gives the text for CAP_EXPIRED', () => {
    expect(summaryText({ ...base, summaryStatus: SummaryStatus.CAP_EXPIRED })).toBe(
      'No summary: the daily AI limit was reached and the wait time ended.',
    );
  });

  it('gives the text for NOT_NEEDED with firstListing true', () => {
    expect(summaryText({ ...base, firstListing: true })).toBe(
      'No summary: this is the first listing.',
    );
  });

  it.each([PollStatus.OK, PollStatus.NOT_LISTED])(
    'gives the text for NOT_NEEDED, status %s, firstListing false',
    (status) => {
      expect(summaryText({ ...base, status })).toBe('No summary: nothing changed.');
    },
  );

  it('gives the text for NOT_NEEDED with status INCOMPLETE', () => {
    expect(summaryText({ ...base, status: PollStatus.INCOMPLETE })).toBe(
      'No summary: the source sent an incomplete listing.',
    );
  });

  it('gives the text for NOT_NEEDED with status FAILED, with the error of the poll', () => {
    expect(summaryText({ ...base, status: PollStatus.FAILED, error: PollError.HTTP_ERROR })).toBe(
      'No summary: the poll failed (HTTP_ERROR).',
    );
  });
});
