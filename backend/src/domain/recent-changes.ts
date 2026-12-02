import { ChangeField } from './enums';
import type { ChangeEntry } from './value-objects';

export const RECENT_CHANGES_PERIOD_MS = 24 * 60 * 60 * 1000;

const FIELD_ORDER: readonly ChangeField[] = [
  ChangeField.TITLE,
  ChangeField.TAGLINE,
  ChangeField.PRICE,
  ChangeField.DESCRIPTION,
  ChangeField.AVAILABILITY,
];

export interface ChangedSnapshot {
  readonly fetchedAt: Date;
  readonly changes: readonly ChangeEntry[];
}

/** The net change of one field in the period (R8.9a). */
export interface FieldChange {
  readonly field: ChangeField;
  /** The `from` value of the oldest entry of the field. */
  readonly from: string;
  /** The `to` value of the newest entry of the field. */
  readonly to: string;
  readonly changeCount: number;
}

export interface RecentChanges {
  readonly since: Date;
  readonly changeCount: number;
  readonly lastChangedAt: Date | null;
  readonly fields: readonly FieldChange[];
}

export function recentChangesSince(now: Date): Date {
  return new Date(now.getTime() - RECENT_CHANGES_PERIOD_MS);
}

/**
 * Puts the changed snapshots of the period together, one entry for each field (R8.9, R8.9a).
 * The snapshots can be in any order. The caller selects only snapshots in the period.
 */
export function recentChanges(now: Date, snapshots: readonly ChangedSnapshot[]): RecentChanges {
  const oldestFirst = [...snapshots].sort((a, b) => a.fetchedAt.getTime() - b.fetchedAt.getTime());

  const byField = new Map<ChangeField, FieldChange>();
  for (const snapshot of oldestFirst) {
    for (const entry of snapshot.changes) {
      const known = byField.get(entry.field);
      byField.set(entry.field, {
        field: entry.field,
        from: known?.from ?? entry.from,
        to: entry.to,
        changeCount: (known?.changeCount ?? 0) + 1,
      });
    }
  }

  return {
    since: recentChangesSince(now),
    changeCount: oldestFirst.length,
    lastChangedAt: oldestFirst.at(-1)?.fetchedAt ?? null,
    fields: FIELD_ORDER.flatMap((field) => {
      const change = byField.get(field);
      return change === undefined ? [] : [change];
    }),
  };
}
