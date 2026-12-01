import { vi } from 'vitest';

/** One request that the code under test sent through `fetch`. */
export interface RecordedRequest {
  readonly method: string;
  readonly url: URL;
  /** The parsed JSON body, or `undefined` if the request has no body. */
  readonly body: unknown;
}

type Handler = (request: RecordedRequest) => Response | Promise<Response>;

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

/**
 * Replaces the global `fetch` with `handler`. The returned list records each request in the
 * order of the calls.
 */
export function mockFetch(handler: Handler): RecordedRequest[] {
  const requests: RecordedRequest[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      const request: RecordedRequest = {
        method: init?.method ?? 'GET',
        url: new URL(urlOf(input), 'http://localhost'),
        body,
      };
      requests.push(request);
      return handler(request);
    }),
  );
  return requests;
}

/** A JSON answer with the given status. A `204` answer has no body. */
export function jsonResponse(status: number, body?: unknown): Response {
  if (body === undefined) {
    return new Response(null, { status });
  }
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
