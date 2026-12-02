import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { apiCompetitor } from '../../../test/apiFixtures';
import { jsonResponse, mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { CompetitorList } from './CompetitorList';

describe('CompetitorList refresh (R9.9)', () => {
  it('requests the list again after 5 seconds and shows the new data', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let competitors = [apiCompetitor({ id: 'acme-crm', lastStatus: null })];
    const requests = mockFetch(() => jsonResponse(200, competitors));

    renderWithProviders(<CompetitorList />);
    expect(await screen.findByText('Waiting for the first poll')).toBeVisible();
    expect(requests).toHaveLength(1);

    competitors = [apiCompetitor({ id: 'acme-crm', lastStatus: 'OK' })];
    await vi.advanceTimersByTimeAsync(4_900);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(100);

    expect(await screen.findByText('Listed')).toBeVisible();
    await waitFor(() => {
      expect(requests).toHaveLength(2);
    });
  });
});
