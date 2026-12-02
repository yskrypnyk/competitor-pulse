import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './apiError';

const MAX_RETRIES = 2;

export const REFRESH_INTERVAL_MS = 5_000;

/**
 * A `4xx` answer does not change when the frontend sends the request again, so the client does
 * not repeat such a request.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status < 500) && failureCount < MAX_RETRIES,
      },
    },
  });
}
