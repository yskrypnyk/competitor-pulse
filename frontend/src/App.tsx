import type { ReactElement } from 'react';
import { Route, Routes } from 'react-router-dom';

import { CompetitorListPage } from './pages/CompetitorListPage';
import { CompetitorTimelinePage } from './pages/CompetitorTimelinePage';

/** The two routes of the frontend (R9). */
export function App(): ReactElement {
  return (
    <Routes>
      <Route path="/" element={<CompetitorListPage />} />
      <Route path="/competitors/:id" element={<CompetitorTimelinePage />} />
    </Routes>
  );
}
