import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';

import { TimeText } from '../../../shared/components/TimeText';
import type { Competitor } from '../types/Competitor';
import { competitorStatusText } from '../utils/competitorStatusText';
import { RemoveCompetitorControl } from './RemoveCompetitorControl';

/** One competitor in the list view (R9.1b, R9.2, R9.5). */
export function CompetitorRow({ competitor }: { readonly competitor: Competitor }): ReactElement {
  return (
    <tr>
      <th scope="row">
        <Link to={`/competitors/${encodeURIComponent(competitor.id)}`}>{competitor.id}</Link>
      </th>
      <td>
        {competitor.lastPolledAt === null ? 'Never' : <TimeText value={competitor.lastPolledAt} />}
      </td>
      <td>{competitorStatusText(competitor)}</td>
      <td>{competitor.changedInLast24h ? 'Changed in last 24h' : ''}</td>
      <td>
        <RemoveCompetitorControl id={competitor.id} />
      </td>
    </tr>
  );
}
