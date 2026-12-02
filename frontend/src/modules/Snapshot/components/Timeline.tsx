import type { ReactElement } from 'react';

import { isApiErrorWithStatus } from '../../../shared/api/apiError';
import { useTimelineQuery } from '../queries';
import { SnapshotCard } from './SnapshotCard';

function errorMessage(error: Error): string {
  return isApiErrorWithStatus(error, 404)
    ? 'The system does not track this competitor.'
    : 'The snapshots could not be loaded.';
}

/** The snapshots of one competitor, newest first, with `Load more`. */
export function Timeline({ competitorId }: { readonly competitorId: string }): ReactElement {
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage, isFetchNextPageError } =
    useTimelineQuery(competitorId);

  if (data === undefined) {
    return error === null ? (
      <p className="notice">Loading the snapshots…</p>
    ) : (
      <p className="notice notice--error" role="alert">
        {errorMessage(error)}
      </p>
    );
  }

  const snapshots = data.pages.flat();
  return (
    <>
      {error !== null && !isFetchNextPageError && (
        <p className="notice notice--error" role="alert">
          {errorMessage(error)}
        </p>
      )}
      {snapshots.length === 0 ? (
        <div className="empty-state">
          <p>This competitor has no snapshots yet.</p>
        </div>
      ) : (
        <ol className="timeline" aria-label="Snapshots">
          {snapshots.map((snapshot) => (
            <li key={snapshot.id}>
              <SnapshotCard snapshot={snapshot} />
            </li>
          ))}
        </ol>
      )}
      {hasNextPage ? (
        <button
          className="button button--secondary"
          type="button"
          disabled={isFetchingNextPage}
          onClick={() => {
            void fetchNextPage();
          }}
        >
          {isFetchingNextPage ? 'Loading older snapshots…' : 'Load more'}
        </button>
      ) : (
        snapshots.length > 0 && <p className="timeline-end">No older snapshots.</p>
      )}
      {isFetchNextPageError && (
        <p className="notice notice--error" role="alert">
          The older snapshots could not be loaded.
        </p>
      )}
    </>
  );
}
