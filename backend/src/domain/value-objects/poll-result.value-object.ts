import type { PollError, PollStatus } from '../enums';
import type { Listing } from './listing.value-object';
import type { PartialListing } from './partial-listing.value-object';

/** What one poll found at the source (R3.1, R3.2). Each status has only the values that it can have. */
export type PollResult =
  | { readonly status: typeof PollStatus.OK; readonly listing: Listing }
  | { readonly status: typeof PollStatus.INCOMPLETE; readonly listing: PartialListing }
  | { readonly status: typeof PollStatus.NOT_LISTED }
  | { readonly status: typeof PollStatus.FAILED; readonly error: PollError };
