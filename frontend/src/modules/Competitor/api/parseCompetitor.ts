import {
  readArray,
  readBoolean,
  readEnum,
  readNullableEnum,
  readNullableString,
  readObject,
  readString,
} from '../../../shared/api/decode';
import { CompetitorState } from '../enums/CompetitorState';
import { PollStatus } from '../enums/PollStatus';
import type { AddCompetitorResult } from '../types/AddCompetitorResult';
import type { Competitor } from '../types/Competitor';

const COMPETITOR_STATES = Object.values(CompetitorState);
const POLL_STATUSES = Object.values(PollStatus);

export function parseCompetitor(value: unknown): Competitor {
  const source = readObject(value, 'competitor');
  return {
    id: readString(source, 'id'),
    state: readEnum(source, 'state', COMPETITOR_STATES),
    createdAt: readString(source, 'createdAt'),
    lastPolledAt: readNullableString(source, 'lastPolledAt'),
    lastStatus: readNullableEnum(source, 'lastStatus', POLL_STATUSES),
    lastChangedAt: readNullableString(source, 'lastChangedAt'),
    changedInLast24h: readBoolean(source, 'changedInLast24h'),
  };
}

export function parseCompetitorList(value: unknown): Competitor[] {
  return readArray(value, 'competitors', parseCompetitor);
}

export function parseAddCompetitorResult(value: unknown): AddCompetitorResult {
  return { id: readString(readObject(value, 'answer'), 'id') };
}
