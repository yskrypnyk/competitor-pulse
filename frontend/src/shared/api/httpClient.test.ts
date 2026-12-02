import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { jsonResponse, mockFetch } from '../../test/fetchMock';
import { ApiError } from './apiError';
import { deleteRequest, getJson, postJson } from './httpClient';

const nameSchema = z.string();

describe('httpClient', () => {
  it('sends a GET request with the query parameters that have a value', async () => {
    const requests = mockFetch(() => jsonResponse(200, 'acme'));

    const answer = await getJson('/api/things', nameSchema, { limit: 50, before: undefined });

    expect(answer).toBe('acme');
    expect(requests).toHaveLength(1);
    expect(requests[0]?.method).toBe('GET');
    expect(requests[0]?.url.pathname).toBe('/api/things');
    expect([...(requests[0]?.url.searchParams.entries() ?? [])]).toEqual([['limit', '50']]);
  });

  it('sends a POST request with a JSON body', async () => {
    const requests = mockFetch(() => jsonResponse(201, 'acme'));

    await postJson('/api/things', { id: 'acme' }, nameSchema);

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

    const error = await postJson('/api/things', { id: 'acme' }, nameSchema).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 409 });
  });

  it('gives an error that names the field if the answer does not match the schema', async () => {
    mockFetch(() => jsonResponse(200, [{ id: 'acme', lastStatus: 'SLEEPING' }]));
    const schema = z.array(z.object({ id: z.string(), lastStatus: z.enum(['OK', 'FAILED']) }));

    await expect(getJson('/api/things', schema)).rejects.toThrow(
      /^The API answer is not valid: 0\.lastStatus: /,
    );
  });

  it('removes the fields of the answer that the schema does not have', async () => {
    mockFetch(() => jsonResponse(200, { id: 'acme', unknownField: 'ignored' }));

    await expect(getJson('/api/things', z.object({ id: z.string() }))).resolves.toEqual({
      id: 'acme',
    });
  });
});
