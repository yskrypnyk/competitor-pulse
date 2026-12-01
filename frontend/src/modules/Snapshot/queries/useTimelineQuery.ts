import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';

import { REFRESH_INTERVAL_MS } from '../../../shared/constants/refreshInterval';
import { listSnapshots } from '../api/snapshotApi';
import type { TimelineData } from '../types/TimelineData';
import { mergeSnapshots } from '../utils/mergeSnapshots';
import { refreshLimit } from '../utils/refreshLimit';
import { snapshotQueryKeys } from './snapshotQueryKeys';

/**
 * The snapshots in the timeline view of one competitor (R9.6), requested again every
 * 5 seconds (R9.9). Each request has no `before` and a `limit` from the size of the view
 * (R9.10). The answer goes into the view and does not replace it (R9.10a), so the older pages
 * from `Load more` stay. The first request has the limit 50, which is the page size.
 */
export function useTimelineQuery(competitorId: string): UseQueryResult<TimelineData> {
  const queryClient = useQueryClient();
  const queryKey = snapshotQueryKeys.timeline(competitorId);
  return useQuery({
    queryKey,
    queryFn: async (): Promise<TimelineData> => {
      const limit = refreshLimit(
        queryClient.getQueryData<TimelineData>(queryKey)?.snapshots.length ?? 0,
      );
      const fresh = await listSnapshots(competitorId, { limit });
      // The view can change during the request, for example by `Load more`.
      const view = queryClient.getQueryData<TimelineData>(queryKey);
      if (view === undefined) {
        return { snapshots: fresh, hasOlder: fresh.length >= limit };
      }
      return { snapshots: mergeSnapshots(view.snapshots, fresh), hasOlder: view.hasOlder };
    },
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}
