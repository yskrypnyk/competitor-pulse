import {
  readArray,
  readBoolean,
  readEnum,
  readField,
  readNullableEnum,
  readNullableInteger,
  readNullableString,
  readObject,
  readString,
} from '../../../shared/api/decode';
import { PollStatus } from '../../Competitor';
import { ChangeField } from '../enums/ChangeField';
import { PollError } from '../enums/PollError';
import { PricePeriod } from '../enums/PricePeriod';
import { SummaryError } from '../enums/SummaryError';
import { SummaryStatus } from '../enums/SummaryStatus';
import type { ChangeEntry } from '../types/ChangeEntry';
import type { PriceDetail } from '../types/PriceDetail';
import type { Snapshot } from '../types/Snapshot';

function parsePriceDetail(value: unknown): PriceDetail | null {
  if (value === null) {
    return null;
  }
  const source = readObject(value, 'priceDetail');
  return {
    originalText: readString(source, 'originalText'),
    amountCents: readNullableInteger(source, 'amountCents'),
    currency: readNullableString(source, 'currency'),
    period: readNullableEnum(source, 'period', Object.values(PricePeriod)),
  };
}

function parseChangeEntry(value: unknown): ChangeEntry {
  const source = readObject(value, 'change');
  return {
    field: readEnum(source, 'field', Object.values(ChangeField)),
    from: readString(source, 'from'),
    to: readString(source, 'to'),
  };
}

export function parseSnapshot(value: unknown): Snapshot {
  const source = readObject(value, 'snapshot');
  return {
    id: readString(source, 'id'),
    fetchedAt: readString(source, 'fetchedAt'),
    status: readEnum(source, 'status', Object.values(PollStatus)),
    error: readNullableEnum(source, 'error', Object.values(PollError)),
    title: readNullableString(source, 'title'),
    tagline: readNullableString(source, 'tagline'),
    price: readNullableString(source, 'price'),
    priceDetail: parsePriceDetail(readField(source, 'priceDetail')),
    description: readNullableString(source, 'description'),
    changed: readBoolean(source, 'changed'),
    firstListing: readBoolean(source, 'firstListing'),
    changes: readArray(readField(source, 'changes'), 'changes', parseChangeEntry),
    summary: readNullableString(source, 'summary'),
    summaryStatus: readEnum(source, 'summaryStatus', Object.values(SummaryStatus)),
    summaryError: readNullableEnum(source, 'summaryError', Object.values(SummaryError)),
  };
}

export function parseSnapshotList(value: unknown): Snapshot[] {
  return readArray(value, 'snapshots', parseSnapshot);
}
