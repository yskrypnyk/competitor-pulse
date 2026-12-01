import type { SummaryError } from '../enums';

/** The result of one attempt for one snapshot (R6.13, R6.19). */
export type SummaryResult =
  | { readonly snapshotId: string; readonly ok: true; readonly summary: string }
  | { readonly snapshotId: string; readonly ok: false; readonly error: SummaryError };
