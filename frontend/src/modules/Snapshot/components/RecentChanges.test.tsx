import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { jsonResponse, mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { RecentChanges } from './RecentChanges';

const answer = {
  since: '2026-09-09T12:00:00.000Z',
  changeCount: 3,
  lastChangedAt: '2026-09-10T11:00:00.000Z',
  fields: [
    { field: 'tagline', from: 'Simple CRM', to: 'CRM for teams', changeCount: 1 },
    { field: 'price', from: '$39/mo', to: '$29/mo', changeCount: 2 },
  ],
};

describe('RecentChanges (R9.6a)', () => {
  it('shows the net change and the count of each field, and the time of the last change', async () => {
    const requests = mockFetch(() => jsonResponse(200, answer));

    renderWithProviders(<RecentChanges competitorId="acme-crm" />);

    const section = await screen.findByRole('region', { name: 'Last 24 hours' });
    expect(requests[0]?.url.pathname).toBe('/api/competitors/acme-crm/recent-changes');
    expect(within(section).getByText('3 changes')).toBeVisible();
    const items = within(
      within(section).getByRole('list', { name: 'Changes in the last 24 hours' }),
    ).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'tagline: Simple CRM → CRM for teams1 change',
      'price: $39/mo → $29/mo2 changes',
    ]);
    expect(within(section).getByText('2026-09-10 11:00:00 UTC')).toBeVisible();
  });

  it('says so when nothing changed in the last 24 hours', async () => {
    mockFetch(() =>
      jsonResponse(200, { ...answer, changeCount: 0, lastChangedAt: null, fields: [] }),
    );

    renderWithProviders(<RecentChanges competitorId="acme-crm" />);

    expect(await screen.findByText('No changes in the last 24 hours.')).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('uses the singular for one change', async () => {
    mockFetch(() =>
      jsonResponse(200, {
        ...answer,
        changeCount: 1,
        fields: [{ field: 'price', from: '$39/mo', to: '$29/mo', changeCount: 1 }],
      }),
    );

    renderWithProviders(<RecentChanges competitorId="acme-crm" />);

    const section = await screen.findByRole('region', { name: 'Last 24 hours' });
    expect(within(section).getAllByText('1 change')).toHaveLength(2);
    expect(within(section).queryByText(/changes$/)).not.toBeInTheDocument();
  });

  it('requests the changes again every 5 seconds (R9.9)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let current: unknown = { ...answer, changeCount: 0, lastChangedAt: null, fields: [] };
    const requests = mockFetch(() => jsonResponse(200, current));

    renderWithProviders(<RecentChanges competitorId="acme-crm" />);
    await screen.findByText('No changes in the last 24 hours.');

    current = answer;
    await vi.advanceTimersByTimeAsync(5_000);

    expect(await screen.findByText('3 changes')).toBeVisible();
    await waitFor(() => {
      expect(requests).toHaveLength(2);
    });
  });

  it('shows nothing for a competitor that is not tracked, because the timeline says so', async () => {
    mockFetch(() => jsonResponse(404, { statusCode: 404, message: 'Not Found' }));

    const { container } = renderWithProviders(<RecentChanges competitorId="unknown" />);

    await waitFor(() => {
      expect(screen.queryByText(/Loading/)).not.toBeInTheDocument();
    });
    expect(container).toBeEmptyDOMElement();
  });
});
