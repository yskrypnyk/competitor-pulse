import type { Knex } from 'knex';
import type {
  ChangeField,
  CompetitorState,
  LlmOperation,
  LlmResult,
  PollError,
  PollStatus,
  PricePeriod,
  SummaryError,
  SummaryStatus,
} from '../../../domain/enums';

/**
 * The row types of the four tables (plan section 4).
 *
 * How the `pg` driver gives the column types:
 * - `timestamptz` is a `Date`.
 * - `bigint` and `bigserial` are a `string`, because a JavaScript number cannot hold all values.
 * - `integer` is a `number`.
 * - `jsonb` is the parsed value. For a write, the value is JSON text (see `toJsonb`).
 */

export interface CompetitorRow {
  /** The internal identity (R1.20). The database makes it if the insert has none. */
  id: string;
  /** The id that the user sends. */
  public_id: string;
  state: CompetitorState;
  created_at: Date;
  /** The due time (R2.2). */
  due_at: Date;
  /** The last listing. `null` is `none`. */
  last_listing_id: string | null;
  /** The listed flag. `null` is "not set". */
  listed: boolean | null;
  /** `fetched_at` of the newest snapshot. A copy for the list view. */
  last_polled_at: Date | null;
  /** `status` of the newest snapshot. A copy for the list view. */
  last_status: PollStatus | null;
  /** `fetched_at` of the newest snapshot with `changed: true`. A copy for the list view. */
  last_changed_at: Date | null;
}

/** One version of a listing with four present fields. */
export interface ListingRow {
  id: string;
  competitor_id: string;
  title: string;
  tagline: string;
  description: string;
  price_original_text: string;
  price_amount_cents: number | null;
  price_currency: string | null;
  price_period: PricePeriod | null;
  created_at: Date;
}

/** One entry of a change list (R5.3). */
export interface ChangeEntryJson {
  field: ChangeField;
  from: string;
  to: string;
}

/** The price detail in a `partial_listing` value (R4.3). */
export interface PriceDetailJson {
  originalText: string;
  amountCents: number | null;
  currency: string | null;
  period: PricePeriod | null;
}

/** The fields of an `INCOMPLETE` snapshot. A field that is not a present field is `null` (R3.1). */
export interface PartialListingJson {
  title: string | null;
  tagline: string | null;
  description: string | null;
  price: PriceDetailJson | null;
}

/** One poll. */
export interface SnapshotRow {
  id: string;
  competitor_id: string;
  fetched_at: Date;
  status: PollStatus;
  error: PollError | null;
  /** Set for `OK` snapshots. */
  listing_id: string | null;
  /** Set for `INCOMPLETE` snapshots only. */
  partial_listing: PartialListingJson | null;
  changed: boolean;
  first_listing: boolean;
  changes: ChangeEntryJson[];
  summary: string | null;
  summary_status: SummaryStatus;
  summary_error: SummaryError | null;
  summary_attempts: number;
  summary_retry_at: Date | null;
}

/** One LLM call (R11.6). */
export interface LlmUsageRow {
  id: string;
  called_at: Date;
  operation: LlmOperation;
  model: string;
  /** `null` while the call is in progress. */
  result: LlmResult | null;
  item_count: number;
  duration_ms: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
}

/** JSON text for a `jsonb` column. */
export type JsonbText = string;

/**
 * Makes the value for a write to a `jsonb` column.
 * The `pg` driver sends a JavaScript array as a PostgreSQL array, which is not valid JSON.
 */
export function toJsonb(value: ChangeEntryJson[] | PartialListingJson): JsonbText {
  return JSON.stringify(value);
}

/** The columns that an insert must have. All other columns are optional. */
type InsertOf<Row, Required extends keyof Row> = Pick<Row, Required> & Partial<Row>;

type SnapshotJsonbColumns = 'changes' | 'partial_listing';

type SnapshotWrite = Omit<SnapshotRow, SnapshotJsonbColumns> & {
  changes: JsonbText;
  partial_listing: JsonbText | null;
};

export type CompetitorInsert = InsertOf<
  CompetitorRow,
  'public_id' | 'state' | 'created_at' | 'due_at'
>;
export type ListingInsert = InsertOf<Omit<ListingRow, 'id'>, Exclude<keyof ListingRow, 'id'>>;
export type SnapshotInsert = InsertOf<
  Omit<SnapshotWrite, 'id'>,
  | 'competitor_id'
  | 'fetched_at'
  | 'status'
  | 'changed'
  | 'first_listing'
  | 'changes'
  | 'summary_status'
>;
export type LlmUsageInsert = InsertOf<
  Omit<LlmUsageRow, 'id'>,
  'called_at' | 'operation' | 'model' | 'item_count'
>;

declare module 'knex/types/tables' {
  interface Tables {
    competitors: Knex.CompositeTableType<
      CompetitorRow,
      CompetitorInsert,
      Partial<Omit<CompetitorRow, 'id'>>
    >;
    listings: Knex.CompositeTableType<ListingRow, ListingInsert, Partial<Omit<ListingRow, 'id'>>>;
    snapshots: Knex.CompositeTableType<
      SnapshotRow,
      SnapshotInsert,
      Partial<Omit<SnapshotWrite, 'id'>>
    >;
    llm_usage: Knex.CompositeTableType<
      LlmUsageRow,
      LlmUsageInsert,
      Partial<Omit<LlmUsageRow, 'id'>>
    >;
  }
}
