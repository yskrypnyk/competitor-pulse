import type { ReactElement } from 'react';

import { AddCompetitorForm, CompetitorList } from '../modules/Competitor';

export function CompetitorListPage(): ReactElement {
  return (
    <main>
      <h1>Competitors</h1>
      <AddCompetitorForm />
      <CompetitorList />
    </main>
  );
}
