/**
 * The query keys of the competitors. The keys of one competitor start with `detail(id)`, so
 * one call can remove all cached data of a removed competitor.
 */
export const competitorQueryKeys = {
  all: ['competitors'] as const,
  list: () => [...competitorQueryKeys.all, 'list'] as const,
  detail: (id: string) => [...competitorQueryKeys.all, 'detail', id] as const,
};
