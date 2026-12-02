import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { REFRESH_INTERVAL_MS } from '../../shared/api/queryClient';
import { competitorQueryKeys } from '../Competitor';
import { getRecentChanges, listSnapshots, type RecentChanges, type Snapshot } from './api';

/** The `limit` of each page request. It is the default of the API. */
const PAGE_SIZE = 50;

/** The page param of the first page: no `before`, so the page has the newest snapshots. */
const NEWEST: string | undefined = undefined;

/**
 * The snapshots of one competitor in pages of 50, newest first. The param of the
 * next page is the `fetchedAt` of the oldest snapshot of a full page. A page with fewer
 * snapshots is the last page.
 *
 * Every 5 seconds all loaded pages are requested again (R9.9). TanStack Query requests the
 * first page with no `before`, and computes the `before` of each later page from the page that
 * it just received. So when a new snapshot arrives, each page starts one snapshot later, and
 * the pages have no gap and no duplicate.
 *
 * The key starts with the detail key of the competitor, so the remove of the competitor also
 * removes its cached snapshots.
 */
export function useTimelineQuery(
  competitorId: string,
): UseInfiniteQueryResult<InfiniteData<Snapshot[], string | undefined>> {
  return useInfiniteQuery({
    queryKey: [...competitorQueryKeys.detail(competitorId), 'snapshots'],
    queryFn: ({ pageParam }) => listSnapshots(competitorId, PAGE_SIZE, pageParam),
    initialPageParam: NEWEST,
    getNextPageParam: (lastPage) =>
      lastPage.length < PAGE_SIZE ? undefined : lastPage.at(-1)?.fetchedAt,
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}

/**
 * The changes of one competitor in the last 24 hours, requested again every 5 seconds. The key
 * starts with the detail key of the competitor, so the remove of the competitor also removes it.
 */
export function useRecentChangesQuery(competitorId: string): UseQueryResult<RecentChanges> {
  return useQuery({
    queryKey: [...competitorQueryKeys.detail(competitorId), 'recent-changes'],
    queryFn: () => getRecentChanges(competitorId),
    refetchInterval: REFRESH_INTERVAL_MS,
  });
}
