import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { REFRESH_INTERVAL_MS } from '../../../shared/constants/refreshInterval';
import { listCompetitors } from '../api/competitorApi';
import type { Competitor } from '../types/Competitor';
import { competitorQueryKeys } from './competitorQueryKeys';

export function useCompetitorsQuery(): UseQueryResult<Competitor[]> {
  return useQuery({
    queryKey: competitorQueryKeys.list(),
    queryFn: listCompetitors,
    // R9.9: the list view requests its data again every 5 seconds while it is open.
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}
