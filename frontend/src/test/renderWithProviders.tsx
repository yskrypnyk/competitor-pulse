import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';

import { createQueryClient } from '../shared/api/queryClient';

export interface RenderWithProvidersResult extends RenderResult {
  readonly queryClient: QueryClient;
}

/** Renders `ui` with a new query client and a router at `path`, as `main.tsx` does. */
export function renderWithProviders(ui: ReactElement, path = '/'): RenderWithProvidersResult {
  const queryClient = createQueryClient();
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
}
