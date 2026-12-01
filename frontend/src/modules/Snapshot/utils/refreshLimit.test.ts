import { describe, expect, it } from 'vitest';

import { refreshLimit } from './refreshLimit';

describe('refreshLimit (R9.10, R9.10b)', () => {
  it.each([
    [0, 50],
    [10, 50],
    [50, 50],
    [120, 120],
    [200, 200],
    [250, 200],
  ])('gives the limit for a view with %i snapshots: %i', (count, limit) => {
    expect(refreshLimit(count)).toBe(limit);
  });
});
