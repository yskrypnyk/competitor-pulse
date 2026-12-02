import { SummaryError } from '../enums';
import type { SummaryResult } from '../value-objects';

export const MAX_SUMMARY_LENGTH = 600;

function usableSummary(text: string): string | null {
  const trimmed = text.trim();
  return trimmed.length >= 1 && trimmed.length <= MAX_SUMMARY_LENGTH ? trimmed : null;
}

/** The answer text is the summary text. */
export function parseSummaryAnswer(text: string): SummaryResult {
  const summary = usableSummary(text);
  return summary === null
    ? { ok: false, error: SummaryError.INVALID_RESPONSE }
    : { ok: true, summary };
}
