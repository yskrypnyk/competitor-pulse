import { useState, type ReactElement } from 'react';

import { useRemoveCompetitorMutation } from '../queries';

/**
 * The `Remove` control of one competitor. The first click asks the user to confirm. The remove
 * request goes out only after the user confirms (R9.5a).
 */
export function RemoveCompetitorControl({ id }: { readonly id: string }): ReactElement {
  const [confirming, setConfirming] = useState(false);
  const removeMutation = useRemoveCompetitorMutation();

  if (!confirming) {
    return (
      <button
        className="button button--secondary button--small"
        type="button"
        onClick={() => {
          setConfirming(true);
        }}
      >
        Remove
      </button>
    );
  }

  return (
    <div className="confirm" role="group" aria-label={`Confirm the remove of ${id}`}>
      <p>Remove {id}? This also removes its history of snapshots.</p>
      <button
        className="button button--danger button--small"
        type="button"
        disabled={removeMutation.isPending}
        onClick={() => {
          removeMutation.mutate(id);
        }}
      >
        Confirm remove
      </button>{' '}
      <button
        className="button button--secondary button--small"
        type="button"
        disabled={removeMutation.isPending}
        onClick={() => {
          setConfirming(false);
          removeMutation.reset();
        }}
      >
        Cancel
      </button>
      {removeMutation.isError && (
        <p className="field-error" role="alert">
          The competitor could not be removed.
        </p>
      )}
    </div>
  );
}
