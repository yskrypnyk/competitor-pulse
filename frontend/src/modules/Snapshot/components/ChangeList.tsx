import type { ReactElement } from 'react';

import type { ChangeEntry } from '../api';

/** The change list of a snapshot. The old value is marked as removed, the new one as added. */
export function ChangeList({
  changes,
}: {
  readonly changes: readonly ChangeEntry[];
}): ReactElement {
  if (changes.length === 0) {
    return <p className="no-changes">No changes.</p>;
  }
  return (
    <ul className="changes" aria-label="Changes">
      {changes.map((change) => (
        <li key={change.field}>
          <span className="change-field">{change.field}</span>: <del>{change.from}</del> →{' '}
          <ins>{change.to}</ins>
        </li>
      ))}
    </ul>
  );
}
