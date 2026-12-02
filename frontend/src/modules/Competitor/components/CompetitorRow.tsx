import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';

import { TimeText } from '../../../shared/components/TimeText';
import type { Competitor, PollStatus } from '../api';
import { competitorStatusText } from '../utils/competitorStatusText';
import { RemoveCompetitorControl } from './RemoveCompetitorControl';

/** The badge colour of each status. The badge always shows the status text too. */
const STATUS_BADGE: Readonly<Record<PollStatus, string>> = {
  OK: 'badge badge--ok',
  INCOMPLETE: 'badge badge--warn',
  NOT_LISTED: 'badge badge--absent',
  FAILED: 'badge badge--danger',
};

/** One competitor in the list view. */
export function CompetitorRow({ competitor }: { readonly competitor: Competitor }): ReactElement {
  return (
    <tr>
      <th scope="row">
        <Link to={`/competitors/${encodeURIComponent(competitor.id)}`}>{competitor.id}</Link>
      </th>
      <td>
        {competitor.lastPolledAt === null ? 'Never' : <TimeText value={competitor.lastPolledAt} />}
      </td>
      <td>
        <span
          className={competitor.lastStatus === null ? 'badge' : STATUS_BADGE[competitor.lastStatus]}
        >
          {competitorStatusText(competitor)}
        </span>
      </td>
      <td>
        {competitor.changedInLast24h && (
          <span className="badge badge--changed">Changed in last 24h</span>
        )}
      </td>
      <td>
        <RemoveCompetitorControl id={competitor.id} />
      </td>
    </tr>
  );
}
