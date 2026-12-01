import { describe, expect, it } from 'vitest';

import { CompetitorState } from '../enums/CompetitorState';
import { PollStatus } from '../enums/PollStatus';
import { competitorStatusText } from './competitorStatusText';

describe('competitorStatusText (R9.3)', () => {
  it('gives "Paused" for a PAUSED competitor, whatever its last status', () => {
    expect(
      competitorStatusText({ state: CompetitorState.PAUSED, lastStatus: PollStatus.FAILED }),
    ).toBe('Paused');
  });

  it.each([
    [null, 'Waiting for the first poll'],
    [PollStatus.OK, 'Listed'],
    [PollStatus.INCOMPLETE, 'Last poll was incomplete'],
    [PollStatus.NOT_LISTED, 'Not found at the source'],
    [PollStatus.FAILED, 'Last poll failed'],
  ])('gives the text for an ACTIVE competitor with lastStatus %s', (lastStatus, text) => {
    expect(competitorStatusText({ state: CompetitorState.ACTIVE, lastStatus })).toBe(text);
  });
});
