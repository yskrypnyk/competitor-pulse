import type { ReactElement } from 'react';

import type { ChangeEntry } from '../types/ChangeEntry';

/** The change list of a snapshot (R5.3, R9.6). */
export function ChangeList({
  changes,
}: {
  readonly changes: readonly ChangeEntry[];
}): ReactElement {
  if (changes.length === 0) {
    return <p>No changes.</p>;
  }
  return (
    <ul aria-label="Changes">
      {changes.map((change) => (
        <li key={change.field}>
          {change.field}: {change.from} → {change.to}
        </li>
      ))}
    </ul>
  );
}
