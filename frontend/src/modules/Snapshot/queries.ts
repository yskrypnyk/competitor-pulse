import {
  useInfiniteQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
} from '@tanstack/react-query';

import { REFRESH_INTERVAL_MS } from '../../shared/api/queryClient';
import { competitorQueryKeys } from '../Competitor';
import { listSnapshots, type Snapshot } from './api';

/** The `limit` of each page request (R8.6 default, R9.8). */
const PAGE_SIZE = 50;

/** The page param of the first page: no `before`, so the page has the newest snapshots. */
const NEWEST: string | undefined = undefined;

/**
 * The snapshots of one competitor in pages of 50, newest first (R9.6, R9.8). The param of the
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
