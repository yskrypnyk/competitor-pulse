import type { PollStatus } from '../../Competitor';
import type { PollError } from '../enums/PollError';
import type { SummaryError } from '../enums/SummaryError';
import type { SummaryStatus } from '../enums/SummaryStatus';
import type { ChangeEntry } from './ChangeEntry';
import type { PriceDetail } from './PriceDetail';

/** The `Snapshot` object of the API (R8.5). All times are ISO 8601 in UTC. */
export interface Snapshot {
  readonly id: string;
  readonly fetchedAt: string;
  readonly status: PollStatus;
  readonly error: PollError | null;
  readonly title: string | null;
  readonly tagline: string | null;
  /** The price text of R4.8, or `null`. */
  readonly price: string | null;
  /** `null` if `price` is `null`. */
  readonly priceDetail: PriceDetail | null;
  readonly description: string | null;
  readonly changed: boolean;
  /** R5.5. */
  readonly firstListing: boolean;
  readonly changes: readonly ChangeEntry[];
  readonly summary: string | null;
  readonly summaryStatus: SummaryStatus;
  readonly summaryError: SummaryError | null;
}
