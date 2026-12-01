import { createServer } from 'node:http';
import {
  closeConnection,
  FakeSourceServer,
  hang,
  json,
  listing,
  notFound,
  rateLimited,
  text,
} from '../../../test/utils/fakers/fake-source-server';
import { loadConfig } from '../config/config';
import { HttpSourceClient } from './http-source-client';

const LISTING = {
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: '$29/mo',
  description: 'Track leads and deals in one place.',
};

describe('HttpSourceClient (R2.8, R2.13)', () => {
  let source: FakeSourceServer;
  const clientFor = (baseUrl: string, timeoutMs = 2000): HttpSourceClient =>
    new HttpSourceClient(
      loadConfig({ SOURCE_BASE_URL: baseUrl, SOURCE_TIMEOUT_MS: String(timeoutMs) }),
    );

  beforeEach(async () => {
    source = await FakeSourceServer.start();
  });

  afterEach(async () => {
    await source.close();
  });

  it('gives the status and the body text of a 200 answer', async () => {
    source.enqueue('acme-crm', listing(LISTING));

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toEqual({
      kind: 'ANSWER',
      status: 200,
      body: JSON.stringify(LISTING),
      retryAfter: null,
    });
  });

  it('gives a 404 answer', async () => {
    source.enqueue('acme-crm', notFound());

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toMatchObject({ kind: 'ANSWER', status: 404 });
  });

  it('gives a 500 answer with its body, which is not JSON', async () => {
    source.enqueue('acme-crm', text(500, '<html>Internal Server Error</html>'));

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toEqual({
      kind: 'ANSWER',
      status: 500,
      body: '<html>Internal Server Error</html>',
      retryAfter: null,
    });
  });

  it('gives a 429 answer with the value of its Retry-After header', async () => {
    source.enqueue('acme-crm', rateLimited('2'));

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toMatchObject({ kind: 'ANSWER', status: 429, retryAfter: '2' });
  });

  it('gives a 429 answer with no Retry-After header', async () => {
    source.enqueue('acme-crm', rateLimited(null));

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toMatchObject({ kind: 'ANSWER', status: 429, retryAfter: null });
  });

  it('does not follow a redirect', async () => {
    source.enqueue('acme-crm', json(301, {}, { location: `${source.url}/listings/other` }));

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toMatchObject({ kind: 'ANSWER', status: 301 });
    expect(source.requests.map((request) => request.id)).toEqual(['acme-crm']);
  });

  it('gives TIMEOUT and stops the request when no answer comes in the timeout', async () => {
    source.enqueue('acme-crm', hang());
    const start = Date.now();

    const response = await clientFor(source.url, 100).fetchListing('acme-crm');

    expect(response).toEqual({ kind: 'TIMEOUT' });
    expect(Date.now() - start).toBeLessThan(1500);
  });

  it('gives TIMEOUT when the answer starts and its body is not complete in the timeout', async () => {
    const slow = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.write('{"title": "Acme');
    });
    await new Promise<void>((resolve) => slow.listen(0, '127.0.0.1', resolve));
    const address = slow.address();
    const port = address !== null && typeof address !== 'string' ? address.port : 0;
    try {
      const response = await clientFor(`http://127.0.0.1:${port}`, 100).fetchListing('acme-crm');

      expect(response).toEqual({ kind: 'TIMEOUT' });
    } finally {
      slow.closeAllConnections();
      await new Promise((resolve) => slow.close(resolve));
    }
  });

  it('gives NETWORK when the source closes the connection with no answer', async () => {
    source.enqueue('acme-crm', closeConnection());

    const response = await clientFor(source.url).fetchListing('acme-crm');

    expect(response).toEqual({ kind: 'NETWORK' });
  });

  it('gives NETWORK when no server is at the address', async () => {
    const url = source.url;
    await source.close();

    const response = await clientFor(url).fetchListing('acme-crm');

    expect(response).toEqual({ kind: 'NETWORK' });
  });

  it('gives NETWORK at once when the caller stops the request', async () => {
    source.enqueue('acme-crm', hang());
    const controller = new AbortController();
    const start = Date.now();

    const pending = clientFor(source.url, 60_000).fetchListing('acme-crm', controller.signal);
    await source.waitForRequests(1);
    controller.abort();

    expect(await pending).toEqual({ kind: 'NETWORK' });
    expect(Date.now() - start).toBeLessThan(1500);
  });

  it('requests /listings/:id at the source address, with or without a slash at its end', async () => {
    await clientFor(source.url).fetchListing('acme-crm');
    await clientFor(`${source.url}/`).fetchListing('globex.crm_v2');

    expect(source.requests.map((request) => request.id)).toEqual(['acme-crm', 'globex.crm_v2']);
  });
});
