import type { ReactElement } from 'react';

import { AddCompetitorForm, CompetitorList } from '../modules/Competitor';

export function CompetitorListPage(): ReactElement {
  return (
    <main className="container">
      <h1>Competitors</h1>
      <AddCompetitorForm />
      <CompetitorList />
    </main>
  );
}
