import { useId, type ReactElement } from 'react';

import { isApiErrorWithStatus } from '../../../shared/api/apiError';
import { TimeText } from '../../../shared/components/TimeText';
import { useRecentChangesQuery } from '../queries';

function changeCountText(count: number): string {
  return count === 1 ? '1 change' : `${count} changes`;
}

/**
 * The net change of each field in the last 24 hours, above the timeline. A competitor that is
 * not tracked shows nothing here, because the timeline already says so.
 */
export function RecentChanges({
  competitorId,
}: {
  readonly competitorId: string;
}): ReactElement | null {
  const headingId = useId();
  const { data, error } = useRecentChangesQuery(competitorId);

  if (data === undefined) {
    if (error === null) {
      return <p className="notice">Loading the changes of the last 24 hours…</p>;
    }
    return isApiErrorWithStatus(error, 404) ? null : (
      <p className="notice notice--error" role="alert">
        The changes of the last 24 hours could not be loaded.
      </p>
    );
  }

  return (
    <section className="recent" aria-labelledby={headingId}>
      <h2 id={headingId}>Last 24 hours</h2>
      {data.changeCount === 0 ? (
        <p className="recent-meta">No changes in the last 24 hours.</p>
      ) : (
        <>
          <p className="recent-meta">
            <span className="badge badge--changed">{changeCountText(data.changeCount)}</span>
            {data.lastChangedAt !== null && (
              <span>
                Last change <TimeText value={data.lastChangedAt} />
              </span>
            )}
          </p>
          <ul className="recent-fields" aria-label="Changes in the last 24 hours">
            {data.fields.map((change) => (
              <li key={change.field}>
                <span>
                  <span className="change-field">{change.field}</span>: <del>{change.from}</del> →{' '}
                  <ins>{change.to}</ins>
                </span>
                <span className="recent-count">{changeCountText(change.changeCount)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
