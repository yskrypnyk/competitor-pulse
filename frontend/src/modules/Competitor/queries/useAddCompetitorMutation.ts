import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { addCompetitor } from '../api/competitorApi';
import type { AddCompetitorResult } from '../types/AddCompetitorResult';
import { competitorQueryKeys } from './competitorQueryKeys';

export function useAddCompetitorMutation(): UseMutationResult<AddCompetitorResult, Error, string> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: addCompetitor,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: competitorQueryKeys.list() }),
  });
}
