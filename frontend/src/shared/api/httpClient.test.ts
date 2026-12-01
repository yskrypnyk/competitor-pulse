import { describe, expect, it } from 'vitest';

import { jsonResponse, mockFetch } from '../../test/fetchMock';
import { ApiError } from './apiError';
import { deleteRequest, getJson, postJson } from './httpClient';

function parseName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('not a string');
  }
  return value;
}

describe('httpClient', () => {
  it('sends a GET request with the query parameters that have a value', async () => {
    const requests = mockFetch(() => jsonResponse(200, 'acme'));

    const answer = await getJson('/api/things', parseName, { limit: 50, before: undefined });

    expect(answer).toBe('acme');
    expect(requests).toHaveLength(1);
    expect(requests[0]?.method).toBe('GET');
    expect(requests[0]?.url.pathname).toBe('/api/things');
    expect([...(requests[0]?.url.searchParams.entries() ?? [])]).toEqual([['limit', '50']]);
  });

  it('sends a POST request with a JSON body', async () => {
    const requests = mockFetch(() => jsonResponse(201, 'acme'));

    await postJson('/api/things', { id: 'acme' }, parseName);

    expect(requests[0]?.method).toBe('POST');
    expect(requests[0]?.body).toEqual({ id: 'acme' });
  });

  it('sends a DELETE request and accepts an answer with no body', async () => {
    const requests = mockFetch(() => jsonResponse(204));

    await deleteRequest('/api/things/acme');

    expect(requests[0]?.method).toBe('DELETE');
  });

  it('gives an ApiError with the HTTP status for an answer that is not 2xx', async () => {
    mockFetch(() => jsonResponse(409, { statusCode: 409, message: 'Conflict' }));

    const error = await postJson('/api/things', { id: 'acme' }, parseName).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409 });
  });

  it('gives an error if the answer does not have the expected form', async () => {
    mockFetch(() => jsonResponse(200, { name: 'acme' }));

    await expect(getJson('/api/things', parseName)).rejects.toThrow('not a string');
  });
});
