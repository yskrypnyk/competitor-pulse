import { describe, expect, it } from 'vitest';

import { competitorStatusText } from './competitorStatusText';

describe('competitorStatusText (R9.3)', () => {
  it.each([
    [null, 'Waiting for the first poll'],
    ['OK', 'Listed'],
    ['INCOMPLETE', 'Last poll was incomplete'],
    ['NOT_LISTED', 'Not found at the source'],
    ['FAILED', 'Last poll failed'],
  ] as const)('gives the text for lastStatus %s', (lastStatus, text) => {
    expect(competitorStatusText({ lastStatus })).toBe(text);
  });
});
