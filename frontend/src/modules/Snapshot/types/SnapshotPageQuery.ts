/** The query parameters of `GET /api/competitors/:id/snapshots` (R8.6). */
export interface SnapshotPageQuery {
  readonly limit: number;
  /** An ISO 8601 time. The answer has only snapshots whose `fetchedAt` is earlier. */
  readonly before?: string;
}
