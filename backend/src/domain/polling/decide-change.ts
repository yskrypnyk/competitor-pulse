import { Availability, ChangeField, PollStatus } from '../enums';
import { formatPrice } from '../listing/format-price';
import { pricesEqual } from '../listing/prices-equal';
import { textsEqual } from '../listing/texts-equal';
import type { ChangeEntry } from '../value-objects/change-entry.value-object';
import type { Listing } from '../value-objects/listing.value-object';
import type { PollResult } from '../value-objects/poll-result.value-object';

/** What one poll means for a competitor (R5.1). */
export interface ChangeDecision {
  readonly changed: boolean;
  /** `true` only for the first listing that the system stores for the competitor (R5.5). */
  readonly firstListing: boolean;
  /** The change list. The order is `availability`, `title`, `tagline`, `price`, `description`. */
  readonly changes: readonly ChangeEntry[];
  /**
   * The last listing after this poll. `null` is `none`.
   * It is also the listing that an `OK` snapshot shows (R5.4).
   */
  readonly lastListing: Listing | null;
  /** `true` if `lastListing` is the listing of this poll. The caller then stores it. */
  readonly lastListingReplaced: boolean;
  /** The listed flag after this poll. `null` is "not set". */
  readonly listed: boolean | null;
}

/**
 * The entries for the listing fields that are not equal (R4.9, R4.10), in a constant order.
 * `from` is from the last listing and `to` is from the new listing (R5.3).
 */
function fieldChanges(from: Listing, to: Listing): ChangeEntry[] {
  const changes: ChangeEntry[] = [];
  if (!textsEqual(from.title, to.title)) {
    changes.push({ field: ChangeField.TITLE, from: from.title, to: to.title });
  }
  if (!textsEqual(from.tagline, to.tagline)) {
    changes.push({ field: ChangeField.TAGLINE, from: from.tagline, to: to.tagline });
  }
  if (!pricesEqual(from.price, to.price)) {
    changes.push({
      field: ChangeField.PRICE,
      from: formatPrice(from.price),
      to: formatPrice(to.price),
    });
  }
  if (!textsEqual(from.description, to.description)) {
    changes.push({ field: ChangeField.DESCRIPTION, from: from.description, to: to.description });
  }
  return changes;
}

const availabilityChange = (from: Availability, to: Availability): ChangeEntry => ({
  field: ChangeField.AVAILABILITY,
  from,
  to,
});

/**
 * Decides if a poll is a change, with the table of R5.1.
 * The comparison is with the last listing, not with the snapshot before (R5.2).
 *
 * @param lastListing The last listing of the competitor. `null` is `none`.
 * @param listed The listed flag. `null` is "not set". It is set when a last listing exists.
 */
export function decideChange(
  lastListing: Listing | null,
  listed: boolean | null,
  pollResult: PollResult,
): ChangeDecision {
  const noChange: ChangeDecision = {
    changed: false,
    firstListing: false,
    changes: [],
    lastListing,
    lastListingReplaced: false,
    listed,
  };

  // Row 8: an INCOMPLETE or FAILED poll changes nothing (R3.4, R3.5).
  if (pollResult.status === PollStatus.INCOMPLETE || pollResult.status === PollStatus.FAILED) {
    return noChange;
  }

  if (lastListing === null) {
    // Row 2: the system has seen no listing, and the source has none.
    if (pollResult.status === PollStatus.NOT_LISTED) {
      return noChange;
    }
    // Row 1: the first listing. It is not a change, because there is nothing to compare it with.
    return {
      changed: false,
      firstListing: true,
      changes: [],
      lastListing: pollResult.listing,
      lastListingReplaced: true,
      listed: true,
    };
  }

  // A last listing exists only after an OK poll, and that poll set the flag. Thus only `false`
  // means that the source did not have the listing at the last OK or NOT_LISTED poll.
  const wasListed = listed !== false;

  if (pollResult.status === PollStatus.NOT_LISTED) {
    // Row 6: the listing was gone and is still gone.
    if (!wasListed) {
      return noChange;
    }
    // Row 5: the listing went. The last listing stays for the comparison when it comes back.
    return {
      ...noChange,
      changed: true,
      changes: [availabilityChange(Availability.LISTED, Availability.NOT_LISTED)],
      listed: false,
    };
  }

  // Rows 3, 4 and 7: an OK poll with a last listing.
  const changes = fieldChanges(lastListing, pollResult.listing);
  if (wasListed) {
    // Row 3: four equal fields.
    if (changes.length === 0) {
      return { ...noChange, listed: true };
    }
    // Row 4.
    return {
      changed: true,
      firstListing: false,
      changes,
      lastListing: pollResult.listing,
      lastListingReplaced: true,
      listed: true,
    };
  }

  // Row 7: the listing came back. If its four fields are equal to the last listing, the last
  // listing stays (R4.12), as in row 3.
  const fieldsChanged = changes.length > 0;
  return {
    changed: true,
    firstListing: false,
    changes: [availabilityChange(Availability.NOT_LISTED, Availability.LISTED), ...changes],
    lastListing: fieldsChanged ? pollResult.listing : lastListing,
    lastListingReplaced: fieldsChanged,
    listed: true,
  };
}
