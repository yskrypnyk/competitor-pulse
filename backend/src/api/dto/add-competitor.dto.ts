/** The answer of `POST /api/competitors` (R8.3). */
export interface AddCompetitorResponse {
  readonly id: string;
}

/**
 * Reads the `id` of the body of `POST /api/competitors`, which is `{ "id": string }` (R8.3).
 * The body can be of each JSON type, or missing. The answer is then `undefined`, which is
 * not a valid id.
 */
export function idOfAddCompetitorBody(body: unknown): unknown {
  if (typeof body !== 'object' || body === null || !('id' in body)) {
    return undefined;
  }
  return body.id;
}
