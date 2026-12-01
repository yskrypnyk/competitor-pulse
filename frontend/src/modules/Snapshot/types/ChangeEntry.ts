import type { ChangeField } from '../enums/ChangeField';

/**
 * One entry of a change list (R5.3). A `price` entry uses the price text of R4.8. An
 * `availability` entry uses `LISTED` and `NOT_LISTED`.
 */
export interface ChangeEntry {
  readonly field: ChangeField;
  readonly from: string;
  readonly to: string;
}
