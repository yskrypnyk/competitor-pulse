import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { apiSnapshot } from '../../../test/apiFixtures';
import { jsonResponse, mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { fetchedAtOf, snapshotRange } from '../../../test/snapshotSeries';
import { Timeline } from './Timeline';

function snapshotArticles(): HTMLElement[] {
  return within(screen.getByRole('list', { name: 'Snapshots' })).getAllByRole('article');
}

describe('Timeline (R9.6 to R9.8)', () => {
  it('shows fetchedAt, status, the four fields, the change list and the summary text of each snapshot, newest first', async () => {
    const requests = mockFetch(() =>
      jsonResponse(200, [
        apiSnapshot({
          id: '2',
          fetchedAt: '2026-09-10T12:15:00.000Z',
          status: 'OK',
          price: '$29/mo',
          changed: true,
          changes: [
            { field: 'price', from: '$39/mo', to: '$29/mo' },
            { field: 'title', from: 'Acme', to: 'Acme CRM' },
          ],
          summary: 'Price dropped from $39/mo to $29/mo.',
          summaryStatus: 'READY',
        }),
        apiSnapshot({
          id: '1',
          fetchedAt: '2026-09-10T12:00:00.000Z',
          status: 'FAILED',
          error: 'TIMEOUT',
          title: null,
          tagline: null,
          price: null,
          priceDetail: null,
          description: null,
        }),
      ]),
    );

    renderWithProviders(<Timeline competitorId="acme-crm" />);

    await screen.findByRole('list', { name: 'Snapshots' });
    expect(requests[0]?.url.pathname).toBe('/api/competitors/acme-crm/snapshots');
    expect(requests[0]?.url.searchParams.get('before')).toBeNull();

    const [newest, oldest] = snapshotArticles();
    if (newest === undefined || oldest === undefined) {
      throw new Error('Two snapshots expected');
    }
    const first = within(newest);
    expect(first.getByText('2026-09-10 12:15:00 UTC')).toBeVisible();
    expect(first.getByText('OK')).toBeVisible();
    expect(first.getAllByRole('definition').map((field) => field.textContent)).toEqual([
      'Acme CRM',
      'Simple CRM for small teams',
      '$29/mo',
      'Track leads and deals in one place.',
    ]);
    const changes = within(first.getByRole('list', { name: 'Changes' })).getAllByRole('listitem');
    expect(changes.map((item) => item.textContent)).toEqual([
      'price: $39/mo → $29/mo',
      'title: Acme → Acme CRM',
    ]);
    expect(first.getByText('Price dropped from $39/mo to $29/mo.')).toBeVisible();
    expect(first.getByText('Changed')).toBeVisible();
    expect(
      first.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(['Summary', 'Changes', 'Listing']);

    const second = within(oldest);
    expect(second.getByText('2026-09-10 12:00:00 UTC')).toBeVisible();
    expect(second.getByText('FAILED')).toBeVisible();
    expect(second.getAllByRole('definition').map((field) => field.textContent)).toEqual([
      'None',
      'None',
      'None',
      'None',
    ]);
    expect(second.getByText('No changes.')).toBeVisible();
    expect(second.getByText('No summary: the poll failed (TIMEOUT).')).toBeVisible();
    expect(second.queryByText('Changed')).not.toBeInTheDocument();
  });

  it('requests the next page with before set to the oldest fetchedAt in the view (R9.8)', async () => {
    const user = userEvent.setup();
    const requests = mockFetch((request) =>
      jsonResponse(
        200,
        request.url.searchParams.get('before') === null
          ? snapshotRange(150, 101)
          : snapshotRange(100, 61),
      ),
    );

    renderWithProviders(<Timeline competitorId="acme-crm" />);
    await screen.findByRole('list', { name: 'Snapshots' });
    expect(snapshotArticles()).toHaveLength(50);

    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('No older snapshots.')).toBeVisible();
    const loadMore = requests[1];
    expect(loadMore?.url.searchParams.get('before')).toBe(fetchedAtOf(101));
    expect(loadMore?.url.searchParams.get('limit')).toBe('50');
    const articles = snapshotArticles();
    expect(articles).toHaveLength(90);
    expect(
      within(articles[89] ?? document.body).getByRole('heading', { level: 2 }),
    ).toHaveTextContent('2026-09-10 13:01:00 UTC');
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('shows that the older snapshots are loading while the Load more request runs', async () => {
    const user = userEvent.setup();
    let answerOlderPage: (response: Response) => void = () => undefined;
    mockFetch((request) =>
      request.url.searchParams.get('before') === null
        ? jsonResponse(200, snapshotRange(150, 101))
        : new Promise<Response>((resolve) => {
            answerOlderPage = resolve;
          }),
    );

    renderWithProviders(<Timeline competitorId="acme-crm" />);
    await screen.findByRole('list', { name: 'Snapshots' });
    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByRole('button', { name: 'Loading older snapshots…' })).toBeDisabled();
    answerOlderPage(jsonResponse(200, snapshotRange(100, 61)));
    expect(await screen.findByText('No older snapshots.')).toBeVisible();
  });

  it('has no Load more control if the first page has all snapshots', async () => {
    mockFetch(() => jsonResponse(200, snapshotRange(3, 1)));

    renderWithProviders(<Timeline competitorId="acme-crm" />);

    expect(await screen.findByText('No older snapshots.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('says so when the competitor is not tracked', async () => {
    mockFetch(() => jsonResponse(404, { statusCode: 404, message: 'Not Found' }));

    renderWithProviders(<Timeline competitorId="unknown" />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The system does not track this competitor.',
    );
  });
});
