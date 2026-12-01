import type { ReactElement } from 'react';

import { useCompetitorsQuery } from '../queries/useCompetitorsQuery';
import { CompetitorRow } from './CompetitorRow';

/** The table of the tracked competitors (R9.1b, R9.2, R9.5). */
export function CompetitorList(): ReactElement {
  const { data: competitors, isError } = useCompetitorsQuery();

  if (competitors === undefined) {
    return isError ? (
      <p role="alert">The competitors could not be loaded.</p>
    ) : (
      <p>Loading the competitors…</p>
    );
  }
  if (competitors.length === 0) {
    return <p>No competitors are tracked.</p>;
  }
  return (
    <>
      {isError && <p role="alert">The list could not be refreshed. It shows older data.</p>}
      <table>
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
    </>
  );
}
