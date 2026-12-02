import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { jsonResponse, mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { AddCompetitorForm } from './AddCompetitorForm';

async function submit(id: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Competitor id'), id);
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

describe('AddCompetitorForm (R9.4)', () => {
  it('sends the id and clears the field after a 201', async () => {
    const requests = mockFetch(() => jsonResponse(201, { id: 'acme-crm' }));
    renderWithProviders(<AddCompetitorForm />);

    await submit('acme-crm');

    expect(screen.getByLabelText('Competitor id')).not.toHaveAttribute('aria-invalid');
    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.url.pathname).toBe('/api/competitors');
    expect(requests[0]?.body).toEqual({ id: 'acme-crm' });
    expect(await screen.findByLabelText('Competitor id')).toHaveValue('');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows "The id is not valid." on 400', async () => {
    mockFetch(() => jsonResponse(400, { statusCode: 400, message: 'Bad Request' }));
    renderWithProviders(<AddCompetitorForm />);

    await submit('Acme CRM');

    expect(await screen.findByRole('alert')).toHaveTextContent('The id is not valid.');
    expect(screen.getByLabelText('Competitor id')).toHaveValue('Acme CRM');
    expect(screen.getByLabelText('Competitor id')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Competitor id')).toHaveAccessibleDescription(
      'The id is not valid.',
    );
  });

  it('shows "This competitor is already tracked." on 409', async () => {
    mockFetch(() => jsonResponse(409, { statusCode: 409, message: 'Conflict' }));
    renderWithProviders(<AddCompetitorForm />);

    await submit('acme-crm');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This competitor is already tracked.',
    );
  });
});
