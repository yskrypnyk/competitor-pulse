import type { ReactElement } from 'react';
import { Link, Route, Routes } from 'react-router-dom';

import { CompetitorListPage } from './pages/CompetitorListPage';
import { CompetitorTimelinePage } from './pages/CompetitorTimelinePage';

/** The page header and the two routes of the frontend. */
export function App(): ReactElement {
  return (
    <>
      <header className="site-header">
        <div className="container">
          <Link to="/" className="brand">
            CompetitorPulse
          </Link>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<CompetitorListPage />} />
        <Route path="/competitors/:id" element={<CompetitorTimelinePage />} />
      </Routes>
    </>
  );
}
