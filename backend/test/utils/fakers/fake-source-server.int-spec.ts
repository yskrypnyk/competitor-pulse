import { FakeClock } from './fake-clock';
import {
  closeConnection,
  FakeSourceServer,
  hang,
  json,
  listing,
  notFound,
  rateLimited,
  text,
} from './fake-source-server';

const LISTING = {
  title: 'Acme CRM',
  tagline: 'Simple CRM for small teams',
  price: '$29/mo',
  description: 'Track leads and deals in one place.',
};

describe('FakeSourceServer', () => {
  let source: FakeSourceServer;
  const get = (id: string): Promise<Response> => fetch(`${source.url}/listings/${id}`);

  beforeEach(async () => {
    source = await FakeSourceServer.start();
  });

  afterEach(async () => {
    await source.close();
  });

  it('answers 404 for an id that has no answers', async () => {
    const response = await get('acme-crm');

    expect(response.status).toBe(404);
  });

  it('gives the next answers of an id in their order, then 404', async () => {
    source.enqueue('acme-crm', listing(LISTING), json(500, { error: 'internal' }));

    const first = await get('acme-crm');
    const second = await get('acme-crm');
    const third = await get('acme-crm');

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual(LISTING);
    expect(second.status).toBe(500);
    expect(third.status).toBe(404);
  });

  it('repeats the default answer of an id after its next answers', async () => {
    source.setDefault('acme-crm', listing(LISTING));
    source.enqueue('acme-crm', notFound());

    expect((await get('acme-crm')).status).toBe(404);
    expect((await get('acme-crm')).status).toBe(200);
    expect((await get('acme-crm')).status).toBe(200);
  });

  it('keeps the answers of each id apart', async () => {
    source.enqueue('acme-crm', listing(LISTING));

    expect((await get('globex-crm')).status).toBe(404);
    expect((await get('acme-crm')).status).toBe(200);
  });

  it('answers 429 with and without a Retry-After header', async () => {
    source.enqueue('acme-crm', rateLimited('2'), rateLimited(null));

    const withHeader = await get('acme-crm');
    const withoutHeader = await get('acme-crm');

    expect(withHeader.status).toBe(429);
    expect(withHeader.headers.get('retry-after')).toBe('2');
    expect(withoutHeader.status).toBe(429);
    expect(withoutHeader.headers.get('retry-after')).toBeNull();
  });

  it('answers with a body that is not JSON', async () => {
    source.enqueue('acme-crm', text(502, '<html>Bad Gateway</html>'));

    const response = await get('acme-crm');

    expect(response.status).toBe(502);
    expect(await response.text()).toBe('<html>Bad Gateway</html>');
  });

  it('closes the connection with no answer', async () => {
    source.enqueue('acme-crm', closeConnection());

    await expect(get('acme-crm')).rejects.toThrow();
  });

  it('holds an answer until the test releases it', async () => {
    const held = source.hold('acme-crm');
    let answered = false;
    const request = get('acme-crm').then((response) => {
      answered = true;
      return response;
    });

    await held.arrived;
    expect(answered).toBe(false);

    held.release(listing(LISTING));
    expect((await request).status).toBe(200);
  });

  it('gives no answer for a hang, until the server closes', async () => {
    source.enqueue('acme-crm', hang());
    const request = get('acme-crm');
    const outcome = request.then(
      () => 'answered',
      () => 'failed',
    );

    await source.waitForRequests(1);
    await source.close();

    expect(await outcome).toBe('failed');
  });

  it('records the id and the start time of each request, in the order of arrival', async () => {
    const clock = new FakeClock(new Date('2026-09-10T12:00:00.000Z'));
    await source.close();
    source = await FakeSourceServer.start({ now: () => clock.now() });

    await get('acme-crm');
    await clock.advance(250);
    await get('globex-crm');
    await clock.advance(250);
    await get('acme-crm');

    expect(source.requests).toEqual([
      { id: 'acme-crm', startedAt: new Date('2026-09-10T12:00:00.000Z') },
      { id: 'globex-crm', startedAt: new Date('2026-09-10T12:00:00.250Z') },
      { id: 'acme-crm', startedAt: new Date('2026-09-10T12:00:00.500Z') },
    ]);
    expect(source.requestsFor('acme-crm')).toHaveLength(2);
  });

  it('answers 404 for a path that is not a listing, and does not record it', async () => {
    const response = await fetch(`${source.url}/health`);

    expect(response.status).toBe(404);
    expect(source.requests).toEqual([]);
  });

  it('decodes the id of the path', async () => {
    await get(encodeURIComponent('a b'));

    expect(source.requests.map((request) => request.id)).toEqual(['a b']);
  });
});
