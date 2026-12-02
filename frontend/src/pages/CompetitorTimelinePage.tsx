import type { ReactElement } from 'react';
import { Link, useParams } from 'react-router-dom';

import { RecentChanges, Timeline } from '../modules/Snapshot';

export function CompetitorTimelinePage(): ReactElement {
  const { id = '' } = useParams();
  return (
    <main className="container">
      <p className="back-link">
        <Link to="/">All competitors</Link>
      </p>
      <h1>Timeline of {id}</h1>
      <RecentChanges competitorId={id} />
      <Timeline competitorId={id} />
    </main>
  );
}
