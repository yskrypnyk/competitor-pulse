import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { apiCompetitor } from '../../../test/apiFixtures';
import { jsonResponse, mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { CompetitorList } from './CompetitorList';

function rowOf(id: string): HTMLElement {
  const row = screen.getByRole('link', { name: id }).closest('tr');
  if (row === null) {
    throw new Error(`No table row for ${id}`);
  }
  return row;
}

describe('CompetitorList (R9.1b, R9.2, R9.5)', () => {
  it('shows the id, lastPolledAt, the status text and the change flag of each competitor', async () => {
    mockFetch(() =>
      jsonResponse(200, [
        apiCompetitor({
          id: 'acme-crm',
          lastPolledAt: '2026-09-10T12:00:00.000Z',
          lastStatus: 'NOT_LISTED',
          lastChangedAt: '2026-09-10T12:00:00.000Z',
          changedInLast24h: true,
        }),
        apiCompetitor({ id: 'beta-io', lastPolledAt: null, lastStatus: null }),
      ]),
    );

    renderWithProviders(<CompetitorList />);

    expect(await screen.findByRole('link', { name: 'acme-crm' })).toHaveAttribute(
      'href',
      '/competitors/acme-crm',
    );
    const acme = within(rowOf('acme-crm'));
    expect(acme.getByText('2026-09-10 12:00:00 UTC')).toBeVisible();
    expect(acme.getByText('Not found at the source')).toBeVisible();
    expect(acme.getByText('Changed in last 24h')).toBeVisible();

    const beta = within(rowOf('beta-io'));
    expect(beta.getByText('Waiting for the first poll')).toBeVisible();
    expect(beta.queryByText('Changed in last 24h')).not.toBeInTheDocument();
  });

  it('says so when no competitor is tracked', async () => {
    mockFetch(() => jsonResponse(200, []));

    renderWithProviders(<CompetitorList />);

    expect(await screen.findByText('No competitors are tracked.')).toBeVisible();
    expect(screen.getByText('Add a competitor id with the form above.')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('sends the remove request only after the user confirms (R9.5a)', async () => {
    const user = userEvent.setup();
    let competitors = [apiCompetitor({ id: 'acme-crm' }), apiCompetitor({ id: 'beta-io' })];
    const requests = mockFetch((request) => {
      if (request.method === 'DELETE') {
        competitors = competitors.filter((competitor) => competitor.id !== 'acme-crm');
        return jsonResponse(204);
      }
      return jsonResponse(200, competitors);
    });
    const deletes = (): number => requests.filter((request) => request.method === 'DELETE').length;

    renderWithProviders(<CompetitorList />);
    await screen.findByRole('link', { name: 'acme-crm' });

    await user.click(within(rowOf('acme-crm')).getByRole('button', { name: 'Remove' }));
    expect(
      within(rowOf('acme-crm')).getByText(
        'Remove acme-crm? This also removes its history of snapshots.',
      ),
    ).toBeVisible();
    expect(deletes()).toBe(0);

    await user.click(within(rowOf('acme-crm')).getByRole('button', { name: 'Cancel' }));
    expect(deletes()).toBe(0);
    expect(within(rowOf('acme-crm')).queryByText(/This also removes/)).not.toBeInTheDocument();

    await user.click(within(rowOf('acme-crm')).getByRole('button', { name: 'Remove' }));
    await user.click(within(rowOf('acme-crm')).getByRole('button', { name: 'Confirm remove' }));

    await waitFor(() => {
      expect(screen.queryByRole('link', { name: 'acme-crm' })).not.toBeInTheDocument();
    });
    expect(deletes()).toBe(1);
    expect(requests.find((request) => request.method === 'DELETE')?.url.pathname).toBe(
      '/api/competitors/acme-crm',
    );
    expect(screen.getByRole('link', { name: 'beta-io' })).toBeVisible();
  });
});
