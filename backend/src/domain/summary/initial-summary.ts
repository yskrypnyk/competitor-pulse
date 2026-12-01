import { Availability, ChangeField, SummaryStatus } from '../enums';
import type { ChangeEntry } from '../value-objects/change-entry.value-object';

/** The summary values of a new snapshot. */
export interface InitialSummary {
  readonly summaryStatus: SummaryStatus;
  readonly summary: string | null;
}

/** R6.1: the constant sentences of an availability change. They need no LLM call (R6.2). */
const SUMMARY_OF_AVAILABILITY: Readonly<Record<Availability, string>> = {
  [Availability.NOT_LISTED]: 'The listing is no longer available at the source.',
  [Availability.LISTED]: 'The listing is available at the source again.',
};

function isAvailability(value: string): value is Availability {
  return value === Availability.LISTED || value === Availability.NOT_LISTED;
}

/**
 * Gives the summary status and the summary of a new snapshot from its change list (R6.1).
 * An empty change list is a snapshot with `changed: false`.
 * Only a change of a listing field waits for the LLM.
 */
export function initialSummary(changes: readonly ChangeEntry[]): InitialSummary {
  const [first] = changes;
  if (first === undefined) {
    return { summaryStatus: SummaryStatus.NOT_NEEDED, summary: null };
  }
  if (
    changes.length === 1 &&
    first.field === ChangeField.AVAILABILITY &&
    isAvailability(first.to)
  ) {
    return { summaryStatus: SummaryStatus.READY, summary: SUMMARY_OF_AVAILABILITY[first.to] };
  }
  return { summaryStatus: SummaryStatus.PENDING, summary: null };
}
