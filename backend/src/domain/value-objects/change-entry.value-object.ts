import type { ChangeField } from '../enums';

/**
 * One entry of a change list (R5.3).
 * A `price` entry has the texts of R4.8. An `availability` entry has `LISTED` and `NOT_LISTED`.
 * All other entries have the normalised texts.
 */
export interface ChangeEntry {
  readonly field: ChangeField;
  readonly from: string;
  readonly to: string;
}
