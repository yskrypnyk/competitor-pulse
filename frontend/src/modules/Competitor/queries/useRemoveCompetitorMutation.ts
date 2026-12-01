import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { removeCompetitor } from '../api/competitorApi';
import { competitorQueryKeys } from './competitorQueryKeys';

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
