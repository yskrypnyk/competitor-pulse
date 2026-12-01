import { useId, useState, type ReactElement, type SubmitEvent } from 'react';

import { ApiError } from '../../../shared/api/apiError';
import { useAddCompetitorMutation } from '../queries/useAddCompetitorMutation';

/** The message for a failed add request (R9.4). */
function errorMessage(error: Error): string {
  if (error instanceof ApiError && error.status === 400) {
    return 'The id is not valid.';
  }
  if (error instanceof ApiError && error.status === 409) {
    return 'This competitor is already tracked.';
  }
  return 'The competitor could not be added. Try again.';
}

/** The form that adds a competitor (R9.4). */
export function AddCompetitorForm(): ReactElement {
  const inputId = useId();
  const [id, setId] = useState('');
  const addMutation = useAddCompetitorMutation();

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    addMutation.mutate(id, {
      onSuccess: () => {
        setId('');
      },
    });
  };

  return (
    <section aria-labelledby={`${inputId}-heading`}>
      <h2 id={`${inputId}-heading`}>Add a competitor</h2>
      <form onSubmit={handleSubmit}>
        <label htmlFor={inputId}>Competitor id</label>{' '}
        <input
          id={inputId}
          name="id"
          type="text"
          autoComplete="off"
          value={id}
          onChange={(event) => {
            setId(event.target.value);
          }}
        />{' '}
        <button type="submit" disabled={addMutation.isPending}>
          Add
        </button>
      </form>
      {addMutation.error !== null && <p role="alert">{errorMessage(addMutation.error)}</p>}
    </section>
  );
}
