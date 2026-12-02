import type { ChangeField } from '../../domain/enums';
import type { RecentChanges } from '../../domain/recent-changes';

/** Times are ISO 8601 in UTC. */
export interface RecentChangesResponse {
  readonly since: string;
  readonly changeCount: number;
  readonly lastChangedAt: string | null;
  readonly fields: readonly {
    readonly field: ChangeField;
    readonly from: string;
    readonly to: string;
    readonly changeCount: number;
  }[];
}

export function toRecentChangesResponse(changes: RecentChanges): RecentChangesResponse {
  return {
    since: changes.since.toISOString(),
    changeCount: changes.changeCount,
    lastChangedAt: changes.lastChangedAt?.toISOString() ?? null,
    fields: changes.fields,
  };
}
