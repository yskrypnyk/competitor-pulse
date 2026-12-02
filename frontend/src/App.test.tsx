import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from './App';
import { jsonResponse, mockFetch } from './test/fetchMock';
import { renderWithProviders } from './test/renderWithProviders';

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

  it('shows the timeline of one competitor at /competitors/:id', async () => {
    mockFetch(() => jsonResponse(200, []));

    renderWithProviders(<App />, '/competitors/acme-crm');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Timeline of acme-crm' }),
    ).toBeVisible();
  });
});
