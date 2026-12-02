import type { SummaryItem } from '../value-objects';
import { MAX_SUMMARY_LENGTH } from './parse-summary-answer';

/** The two texts of one LLM call. */
export interface SummaryRequest {
  readonly system: string;
  readonly user: string;
}

/** R6.9a: all instructions are in the system text. */
const SYSTEM_TEXT = [
  'You explain a change to the product listing of a competitor to a product manager.',
  'The user text has one line for each changed field in the format "<field>: <from> -> <to>".',
  'The field is title, tagline, price, description or availability.',
  'Then the user text has the competitor id and the snapshot id.',
  `Write a summary of the change in plain English, in one to three sentences and in a maximum of ${MAX_SUMMARY_LENGTH} characters.`,
  'Answer with the summary text only.',
].join('\n');

/** One line of the change list: `<field>: <from> -> <to>`. */
function changeLine(change: SummaryItem['changes'][number]): string {
  return `${change.field}: ${change.from} -> ${change.to}`;
}

/**
 * Writes the request texts for one snapshot.
 * The user text starts with the change list. The competitor id and the snapshot id follow it.
 */
export function buildSummaryRequest(item: SummaryItem): SummaryRequest {
  return {
    system: SYSTEM_TEXT,
    user: [
      ...item.changes.map(changeLine),
      `Competitor: ${item.competitorId}`,
      `Snapshot: ${item.snapshotId}`,
    ].join('\n'),
  };
}
