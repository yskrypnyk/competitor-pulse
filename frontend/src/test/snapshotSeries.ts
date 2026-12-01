import { apiSnapshot, type ApiObject } from './apiFixtures';

const START = Date.UTC(2026, 8, 10, 12, 0, 0);

/** The `fetchedAt` of snapshot number `n`. A larger `n` is a later poll. */
export function fetchedAtOf(n: number): string {
  return new Date(START + n * 60_000).toISOString();
}

/** Snapshot number `n`, with the id `s<n>`. */
export function snapshotNumber(n: number, overrides: ApiObject = {}): ApiObject {
  return apiSnapshot({ id: `s${n}`, fetchedAt: fetchedAtOf(n), ...overrides });
}

/** Snapshots number `newest` down to number `oldest`, newest first, as the API sends them. */
export function snapshotRange(newest: number, oldest: number): ApiObject[] {
  const snapshots: ApiObject[] = [];
  for (let n = newest; n >= oldest; n -= 1) {
    snapshots.push(snapshotNumber(n));
  }
  return snapshots;
}

/** The id `s<n>` of the snapshot whose `fetchedAt` is `fetchedAt`. */
export function idOfFetchedAt(fetchedAt: string): string {
  return `s${(Date.parse(fetchedAt) - START) / 60_000}`;
}
