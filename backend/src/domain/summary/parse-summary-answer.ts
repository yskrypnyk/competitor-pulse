import { SummaryError } from '../enums';
import type { SummaryItem } from '../value-objects/summary-item.value-object';
import type { SummaryResult } from '../value-objects/summary-result.value-object';
import { assertSingleBatch } from './batch-size';

/** R6.18: the maximum length of a usable summary text. */
export const MAX_SUMMARY_LENGTH = 600;

/** R6.18, R6.19: the summary text after the whitespace at its ends is removed, or `null`. */
function usableSummary(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_SUMMARY_LENGTH ? trimmed : null;
}

/**
 * Reads the answer text of one LLM call. Gives one result for each snapshot of the batch.
 * For a batch size of 1, the answer text is the summary text of the one snapshot (R6.14).
 */
export function parseSummaryAnswer(
  text: string,
  batch: readonly SummaryItem[],
  batchSize: number,
): SummaryResult[] {
  assertSingleBatch(batch.length, batchSize);
  return batch.map((item): SummaryResult => {
    const summary = usableSummary(text);
    return summary === null
      ? { snapshotId: item.snapshotId, ok: false, error: SummaryError.INVALID_RESPONSE }
      : { snapshotId: item.snapshotId, ok: true, summary };
  });
}
