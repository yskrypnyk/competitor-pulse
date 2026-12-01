import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { ApiObject } from '../../../test/apiFixtures';
import { jsonResponse, mockFetch, type RecordedRequest } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { idOfFetchedAt, snapshotNumber, snapshotRange } from '../../../test/snapshotSeries';
import { Timeline } from './Timeline';

const REFRESH_MS = 5_000;

/**
 * A fake snapshots endpoint that answers as R8.6 describes, from `all` (newest first).
 * The test changes `all` to simulate new polls and new summaries.
 */
function snapshotsEndpoint(initial: ApiObject[]): {
  requests: RecordedRequest[];
  setAll: (snapshots: ApiObject[]) => void;
} {
  let all = initial;
  const requests = mockFetch((request) => {
    const limit = Number(request.url.searchParams.get('limit') ?? '50');
    const before = request.url.searchParams.get('before');
    const page = all
      .filter((snapshot) => before === null || String(snapshot.fetchedAt) < before)
      .slice(0, limit);
    return jsonResponse(200, page);
  });
  return {
    requests,
    setAll: (snapshots) => {
      all = snapshots;
    },
  };
}

function shownIds(): string[] {
  return within(screen.getByRole('list', { name: 'Snapshots' }))
    .getAllByRole('article')
    .map((article) => idOfFetchedAt(article.querySelector('time')?.dateTime ?? ''));
}

async function refresh(requests: RecordedRequest[]): Promise<RecordedRequest> {
  const count = requests.length;
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  await waitFor(() => {
    expect(requests.length).toBeGreaterThan(count);
  });
  const request = requests[count];
  if (request === undefined) {
    throw new Error('No refresh request');
  }
  return request;
}

describe('Timeline refresh (R9.9 to R9.10b)', () => {
  it('requests the newest snapshots every 5 seconds with limit 50 for a view of 10, replaces by id and adds new snapshots at the top', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const endpoint = snapshotsEndpoint(snapshotRange(10, 1));

    renderWithProviders(<Timeline competitorId="acme-crm" />);
    await screen.findByRole('list', { name: 'Snapshots' });
    expect(shownIds()).toHaveLength(10);

    endpoint.setAll([
      snapshotNumber(11),
      snapshotNumber(10, { summary: 'Price dropped.', summaryStatus: 'READY' }),
      ...snapshotRange(9, 1),
    ]);
    const request = await refresh(endpoint.requests);

    expect(request.url.searchParams.get('before')).toBeNull();
    expect(request.url.searchParams.get('limit')).toBe('50');
    expect(await screen.findByText('Price dropped.')).toBeVisible();
    expect(shownIds()).toEqual([
      's11',
      's10',
      's9',
      's8',
      's7',
      's6',
      's5',
      's4',
      's3',
      's2',
      's1',
    ]);
  });

  it('uses the number of snapshots in the view as the limit and keeps the older snapshots', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const endpoint = snapshotsEndpoint(snapshotRange(150, 61));

    renderWithProviders(<Timeline competitorId="acme-crm" />);
    await screen.findByRole('list', { name: 'Snapshots' });
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByText('No older snapshots.');
    expect(shownIds()).toHaveLength(90);

    endpoint.setAll(snapshotRange(151, 61));
    const request = await refresh(endpoint.requests);

    expect(request.url.searchParams.get('limit')).toBe('90');
    await waitFor(() => {
      expect(shownIds()[0]).toBe('s151');
    });
    const ids = shownIds();
    expect(ids).toHaveLength(91);
    expect(new Set(ids).size).toBe(91);
    expect(ids.at(-1)).toBe('s61');
  });

  it('uses a limit of 200 for a view with 250 snapshots', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const endpoint = snapshotsEndpoint(snapshotRange(300, 1));

    renderWithProviders(<Timeline competitorId="acme-crm" />);
    await screen.findByRole('list', { name: 'Snapshots' });
    for (let page = 2; page <= 5; page += 1) {
      await user.click(screen.getByRole('button', { name: 'Load more' }));
      await waitFor(() => {
        expect(shownIds()).toHaveLength(page * 50);
      });
    }

    const request = await refresh(endpoint.requests);

    expect(request.url.searchParams.get('limit')).toBe('200');
    expect(request.url.searchParams.get('before')).toBeNull();
    expect(shownIds()).toHaveLength(250);
  });
});
