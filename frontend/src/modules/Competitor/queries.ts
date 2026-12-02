import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { REFRESH_INTERVAL_MS } from '../../shared/api/queryClient';
import {
  addCompetitor,
  listCompetitors,
  removeCompetitor,
  type AddCompetitorResult,
  type Competitor,
} from './api';

/**
 * The query keys of the competitors. The keys of one competitor start with `detail(id)`, so
 * one call can remove all cached data of a removed competitor.
 */
export const competitorQueryKeys = {
  all: ['competitors'] as const,
  list: () => [...competitorQueryKeys.all, 'list'] as const,
  detail: (id: string) => [...competitorQueryKeys.all, 'detail', id] as const,
};

export function useCompetitorsQuery(): UseQueryResult<Competitor[]> {
  return useQuery({
    queryKey: competitorQueryKeys.list(),
    queryFn: listCompetitors,
    // R9.9: the list view requests its data again every 5 seconds while it is open.
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}

export function useAddCompetitorMutation(): UseMutationResult<AddCompetitorResult, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addCompetitor,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: competitorQueryKeys.list() }),
  });
}

/**
 * Removes a competitor. After the request, the list is requested again, also after a `404`,
 * because then the competitor is already removed. The cached timeline of the competitor is
 * removed, so a new competitor with the same id does not show the old snapshots (R1.21).
 */
export function useRemoveCompetitorMutation(): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeCompetitor,
    onSettled: async (_data, _error, id) => {
      queryClient.removeQueries({ queryKey: competitorQueryKeys.detail(id) });
      await queryClient.invalidateQueries({ queryKey: competitorQueryKeys.list() });
    },
  });
}
