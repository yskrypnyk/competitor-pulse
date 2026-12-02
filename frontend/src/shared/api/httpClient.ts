import type { z } from 'zod';

import { ApiError } from './apiError';

/** The query parameters of a request. A parameter with the value `undefined` is not sent. */
export type QueryParams = Readonly<Record<string, string | number | undefined>>;

function urlWithQuery(path: string, query: QueryParams): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined) {
      params.set(name, String(value));
    }
  }
  const text = params.toString();
  return text === '' ? path : `${path}?${text}`;
}

interface SendOptions {
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly query?: QueryParams;
  /** A value that the client sends as JSON. */
  readonly json?: unknown;
}

async function send(path: string, { method, query = {}, json }: SendOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const init: RequestInit = { method, headers };
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(json);
  }
  const response = await fetch(urlWithQuery(path, query), init);
  if (!response.ok) {
    throw new ApiError(response.status, `${method} ${path} failed with status ${response.status}`);
  }
  return response;
}

/**
 * Reads the JSON body with `schema`. An answer that does not match the schema fails here, with
 * a message that names each wrong field, and not later in a component.
 */
async function readJson<T>(response: Response, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await response.json();
  const result = schema.safeParse(body);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) =>
        `${issue.path.length === 0 ? '(answer)' : issue.path.map(String).join('.')}: ${issue.message}`,
    );
    throw new Error(`The API answer is not valid: ${problems.join('; ')}`);
  }
  return result.data;
}

export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  query: QueryParams = {},
): Promise<T> {
  return readJson(await send(path, { method: 'GET', query }), schema);
}

export async function postJson<T>(path: string, body: unknown, schema: z.ZodType<T>): Promise<T> {
  return readJson(await send(path, { method: 'POST', json: body }), schema);
}

export async function deleteRequest(path: string): Promise<void> {
  await send(path, { method: 'DELETE' });
}
