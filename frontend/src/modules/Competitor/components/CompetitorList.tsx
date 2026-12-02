import type { ReactElement } from 'react';

import { useCompetitorsQuery } from '../queries';
import { CompetitorRow } from './CompetitorRow';

/** The table of the tracked competitors. */
export function CompetitorList(): ReactElement {
  const { data: competitors, isError } = useCompetitorsQuery();

  if (competitors === undefined) {
    return isError ? (
      <p className="notice notice--error" role="alert">
        The competitors could not be loaded.
      </p>
    ) : (
      <p className="notice">Loading the competitors…</p>
    );
  }
  if (competitors.length === 0) {
    return (
      <div className="empty-state">
        <p>No competitors are tracked.</p>
        <p>Add a competitor id with the form above.</p>
      </div>
    );
  }
  return (
    <>
      {isError && (
        <p className="notice notice--error" role="alert">
          The list could not be refreshed. It shows older data.
        </p>
      )}
      <div className="table-wrap">
        <table className="table">
          <caption>Tracked competitors</caption>
          <thead>
            <tr>
              <th scope="col">Id</th>
              <th scope="col">Last poll</th>
              <th scope="col">Status</th>
              <th scope="col">Change</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {competitors.map((competitor) => (
              <CompetitorRow key={competitor.id} competitor={competitor} />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
