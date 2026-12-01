import type { SummaryItem } from '../value-objects/summary-item.value-object';
import { assertSingleBatch } from './batch-size';
import { MAX_SUMMARY_LENGTH } from './parse-summary-answer';

/** The two texts of one LLM call. */
export interface SummaryRequest {
  /** The instructions (R6.9a). */
  readonly system: string;
  /** The data only (R6.9, R6.9a). */
  readonly user: string;
}

/** R6.9a: all instructions are in the system text. */
const SYSTEM_TEXT_SINGLE = [
  'You explain a change to the product listing of a competitor to a product manager.',
  'The user text has one line for each changed field in the format "<field>: <from> -> <to>".',
  'The field is title, tagline, price, description or availability.',
  'Then the user text has the competitor id and the snapshot id.',
  `Write a summary of the change in plain English, in one to three sentences and in a maximum of ${MAX_SUMMARY_LENGTH} characters.`,
  'Answer with the summary text only.',
].join('\n');

/** One line of the change list: `<field>: <from> -> <to>` (R6.9b). */
function changeLine(change: SummaryItem['changes'][number]): string {
  return `${change.field}: ${change.from} -> ${change.to}`;
}

/**
 * Writes the request texts for one batch (R6.9 to R6.9b).
 * For a batch size of 1, the user text starts with the change list. The competitor id and the
 * snapshot id follow it (R6.9b).
 */
export function buildSummaryRequest(
  batch: readonly SummaryItem[],
  batchSize: number,
): SummaryRequest {
  assertSingleBatch(batch.length, batchSize);
  const [item] = batch;
  if (item === undefined) {
    throw new RangeError('A batch has one or more snapshots.');
  }
  return {
    system: SYSTEM_TEXT_SINGLE,
    user: [
      ...item.changes.map(changeLine),
      `Competitor: ${item.competitorId}`,
      `Snapshot: ${item.snapshotId}`,
    ].join('\n'),
  };
}
