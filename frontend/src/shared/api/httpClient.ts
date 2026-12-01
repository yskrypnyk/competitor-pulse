import { ApiError } from './apiError';

/** The query parameters of a request. A parameter with the value `undefined` is not sent. */
export type QueryParams = Readonly<Record<string, string | number | undefined>>;

/** Reads an API answer of type `unknown` into a typed value, or throws an error. */
export type Parser<T> = (value: unknown) => T;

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

async function readJson<T>(response: Response, parse: Parser<T>): Promise<T> {
  const body: unknown = await response.json();
  return parse(body);
}

export async function getJson<T>(
  path: string,
  parse: Parser<T>,
  query: QueryParams = {},
): Promise<T> {
  return readJson(await send(path, { method: 'GET', query }), parse);
}

export async function postJson<T>(path: string, body: unknown, parse: Parser<T>): Promise<T> {
  return readJson(await send(path, { method: 'POST', json: body }), parse);
}

export async function deleteRequest(path: string): Promise<void> {
  await send(path, { method: 'DELETE' });
}
