import { SummaryError } from '../enums';
import type { SummaryResult } from '../value-objects/summary-result.value-object';

/** R6.18: the maximum length of a usable summary text. */
export const MAX_SUMMARY_LENGTH = 600;

/** R6.18, R6.19: the summary text after the whitespace at its ends is removed, or `null`. */
function usableSummary(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_SUMMARY_LENGTH ? trimmed : null;
}

/** Reads the answer text of one LLM call. The answer text is the summary text (R6.14). */
export function parseSummaryAnswer(text: string): SummaryResult {
  const summary = usableSummary(text);
  return summary === null
    ? { ok: false, error: SummaryError.INVALID_RESPONSE }
    : { ok: true, summary };
}
