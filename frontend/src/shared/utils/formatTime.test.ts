import { describe, expect, it } from 'vitest';

import { formatTime } from './formatTime';

describe('formatTime', () => {
  it('shows an API time in UTC, to the second', () => {
    expect(formatTime('2026-09-10T12:03:04.567Z')).toBe('2026-09-10 12:03:04 UTC');
  });

  it('shows a time with an offset in UTC', () => {
    expect(formatTime('2026-09-10T14:03:04+02:00')).toBe('2026-09-10 12:03:04 UTC');
  });
});
