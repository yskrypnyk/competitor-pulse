import type { ReactElement } from 'react';

import { isApiErrorWithStatus } from '../../../shared/api/apiError';
import { useLoadMoreSnapshotsMutation } from '../queries/useLoadMoreSnapshotsMutation';
import { useTimelineQuery } from '../queries/useTimelineQuery';
import { SnapshotCard } from './SnapshotCard';

function errorMessage(error: Error): string {
  return isApiErrorWithStatus(error, 404)
    ? 'The system does not track this competitor.'
    : 'The snapshots could not be loaded.';
}

/** The snapshots of one competitor, newest first, with `Load more` (R9.6 to R9.8). */
export function Timeline({ competitorId }: { readonly competitorId: string }): ReactElement {
  const { data, error } = useTimelineQuery(competitorId);
  const loadMore = useLoadMoreSnapshotsMutation(competitorId);

  if (data === undefined) {
    return error === null ? (
      <p>Loading the snapshots…</p>
    ) : (
      <p role="alert">{errorMessage(error)}</p>
    );
  }

  const { snapshots, hasOlder } = data;
  const oldest = snapshots.at(-1);
  return (
    <>
      {error !== null && <p role="alert">{errorMessage(error)}</p>}
      {snapshots.length === 0 ? (
        <p>This competitor has no snapshots yet.</p>
      ) : (
        <ol aria-label="Snapshots">
          {snapshots.map((snapshot) => (
            <li key={snapshot.id}>
              <SnapshotCard snapshot={snapshot} />
            </li>
          ))}
        </ol>
      )}
      {hasOlder && oldest !== undefined ? (
        <button
          type="button"
          disabled={loadMore.isPending}
          onClick={() => {
            loadMore.mutate(oldest.fetchedAt);
          }}
        >
          Load more
        </button>
      ) : (
        snapshots.length > 0 && <p>No older snapshots.</p>
      )}
      {loadMore.isError && <p role="alert">The older snapshots could not be loaded.</p>}
    </>
  );
}
