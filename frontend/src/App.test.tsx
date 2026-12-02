import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';
import { jsonResponse, mockFetch } from './test/fetchMock';
import { renderWithProviders } from './test/renderWithProviders';
import { snapshotRange } from './test/snapshotSeries';

describe('App routes', () => {
  it('shows the competitor list at /', async () => {
    mockFetch(() => jsonResponse(200, []));

    renderWithProviders(<App />, '/');

    expect(await screen.findByRole('heading', { level: 1, name: 'Competitors' })).toBeVisible();
  });

  it('has a header with the product name that links to the list', async () => {
    mockFetch(() => jsonResponse(200, []));

    renderWithProviders(<App />, '/competitors/acme-crm');

    const banner = await screen.findByRole('banner');
    expect(within(banner).getByRole('link', { name: 'CompetitorPulse' })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('shows the changes of the last 24 hours above the timeline (R9.6a)', async () => {
    mockFetch((request) =>
      request.url.pathname.endsWith('/recent-changes')
        ? jsonResponse(200, { changeCount: 0, lastChangedAt: null, fields: [] })
        : jsonResponse(200, snapshotRange(2, 1)),
    );

    renderWithProviders(<App />, '/competitors/acme-crm');

    const recent = await screen.findByRole('region', { name: 'Last 24 hours' });
    const timeline = await screen.findByRole('list', { name: 'Snapshots' });
    expect(
      recent.compareDocumentPosition(timeline) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows the timeline of one competitor at /competitors/:id', async () => {
    mockFetch(() => jsonResponse(200, []));

    renderWithProviders(<App />, '/competitors/acme-crm');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Timeline of acme-crm' }),
    ).toBeVisible();
  });
});
