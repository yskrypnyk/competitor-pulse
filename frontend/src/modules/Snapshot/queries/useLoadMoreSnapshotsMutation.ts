import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { listSnapshots } from '../api/snapshotApi';
import { PAGE_SIZE } from '../constants/snapshotPaging';
import type { Snapshot } from '../types/Snapshot';
import type { TimelineData } from '../types/TimelineData';
import { appendOlderSnapshots } from '../utils/appendOlderSnapshots';
import { snapshotQueryKeys } from './snapshotQueryKeys';

/**
 * Requests the page of snapshots before the time `before` (R9.8) and adds it to the view.
 * A refresh that is in progress is cancelled first, so its answer cannot replace the view
 * after the page was added. The next refresh starts at its usual time.
 */
export function useLoadMoreSnapshotsMutation(
  competitorId: string,
): UseMutationResult<Snapshot[], Error, string> {
  const queryClient = useQueryClient();
  const queryKey = snapshotQueryKeys.timeline(competitorId);
  return useMutation({
    mutationFn: (before: string) => listSnapshots(competitorId, { limit: PAGE_SIZE, before }),
    onSuccess: async (page) => {
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<TimelineData>(queryKey, (view) =>
        view === undefined ? view : appendOlderSnapshots(view, page, PAGE_SIZE),
      );
    },
  });
}
