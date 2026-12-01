import type { Knex } from 'knex';
import { FakeClock } from '../../../test/utils/fakers/fake-clock';
import {
  closeLlm,
  completion,
  FakeLlmServer,
  hangLlm,
  raw,
} from '../../../test/utils/fakers/fake-llm-server';
import { createTestDatabase, type TestDatabase } from '../../../test/utils/database/test-database';
import type { LlmRequest } from '../../domain/interfaces/llm-connector.interface';
import { loadConfig } from '../config/config';
import type { LlmUsageRow } from '../data/knex/knex.tables';
import { HttpLlmConnector } from './http-llm-connector';

const START = new Date('2026-09-10T12:00:00.000Z');

const REQUEST: LlmRequest = {
  operation: 'CHANGE_SUMMARY',
  system: 'Explain the change.',
  user: 'price: $39/mo -> $29/mo\nCompetitor: acme-crm\nSnapshot: 7',
  itemCount: 1,
};

describe('HttpLlmConnector (R11.1 to R11.9, R6.12)', () => {
  let database: TestDatabase;
  let knex: Knex;
  let llm: FakeLlmServer;
  let clock: FakeClock;

  const connectorFor = (env: Record<string, string> = {}): HttpLlmConnector =>
    new HttpLlmConnector(
      loadConfig({
        LLM_BASE_URL: llm.baseUrl,
        LLM_API_KEY: 'test-key',
        LLM_MODEL: 'test-model',
        LLM_TIMEOUT_MS: '2000',
        ...env,
      }),
      clock,
      knex,
    );
  const usage = async (): Promise<LlmUsageRow[]> => knex('llm_usage').orderBy('id');

  beforeAll(async () => {
    database = await createTestDatabase();
    knex = database.knex;
  });

  afterAll(async () => {
    await database.destroy();
  });

  beforeEach(async () => {
    await knex('llm_usage').delete();
    llm = await FakeLlmServer.start();
    clock = new FakeClock(START);
  });

  afterEach(async () => {
    await llm.close();
  });

  describe('the request (R11.4, R11.5)', () => {
    it('sends the OpenAI Chat Completions request with the model, the key and the two texts', async () => {
      llm.enqueue(completion('Price dropped.'));

      await connectorFor().complete(REQUEST);

      expect(llm.requests).toEqual([
        {
          path: '/v1/chat/completions',
          authorization: 'Bearer test-key',
          body: {
            model: 'test-model',
            messages: [
              { role: 'system', content: REQUEST.system },
              { role: 'user', content: REQUEST.user },
            ],
          },
        },
      ]);
    });

    it('accepts a base address with a slash at its end', async () => {
      llm.enqueue(completion('Price dropped.'));

      await connectorFor({ LLM_BASE_URL: `${llm.baseUrl}/` }).complete(REQUEST);

      expect(llm.requests.map((request) => request.path)).toEqual(['/v1/chat/completions']);
    });
  });

  describe('the answer (R6.12)', () => {
    it('gives the text of a 200 answer', async () => {
      llm.enqueue(completion('Price dropped from $39/mo to $29/mo.'));

      expect(await connectorFor().complete(REQUEST)).toEqual({
        ok: true,
        text: 'Price dropped from $39/mo to $29/mo.',
      });
    });

    it('gives TIMEOUT when no answer comes in LLM_TIMEOUT_MS', async () => {
      llm.enqueue(hangLlm());
      const start = Date.now();

      const answer = await connectorFor({ LLM_TIMEOUT_MS: '100' }).complete(REQUEST);

      expect(answer).toEqual({ ok: false, error: 'TIMEOUT' });
      expect(Date.now() - start).toBeLessThan(1500);
    });

    it.each([
      ['a 500 answer', raw(500, '{"error":{"message":"failure"}}')],
      ['a 429 answer', raw(429, '{"error":{"message":"rate limit"}}')],
      ['a 401 answer', raw(401, '{"error":{"message":"bad key"}}')],
      ['a closed connection', closeLlm()],
    ])('gives ERROR for %s', async (_name, answer) => {
      llm.enqueue(answer);

      expect(await connectorFor().complete(REQUEST)).toEqual({ ok: false, error: 'ERROR' });
    });

    it('gives ERROR when no server is at the address', async () => {
      const connector = connectorFor();
      await llm.close();

      expect(await connector.complete(REQUEST)).toEqual({ ok: false, error: 'ERROR' });
      llm = await FakeLlmServer.start();
    });

    it.each([
      ['a content that is null', completion(null)],
      ['a content that is a number', completion(42)],
      ['an empty content', completion('')],
      ['a body that is not JSON', raw(200, 'Hello')],
      ['a body with no choices', raw(200, '{"choices":[]}')],
      ['a body that is a JSON list', raw(200, '[]')],
    ])('gives INVALID_RESPONSE for %s', async (_name, answer) => {
      llm.enqueue(answer);

      expect(await connectorFor().complete(REQUEST)).toEqual({
        ok: false,
        error: 'INVALID_RESPONSE',
      });
    });
  });

  describe('the usage record (R11.6, R11.7)', () => {
    it('stores the record before the request, and adds the result when the call ends', async () => {
      const held = llm.hold();
      const pending = connectorFor().complete({ ...REQUEST, itemCount: 3 });
      await held.arrived;

      const [record, ...others] = await usage();
      expect(others).toEqual([]);
      expect(record).toEqual({
        id: record?.id,
        called_at: START,
        operation: 'CHANGE_SUMMARY',
        model: 'test-model',
        result: null,
        item_count: 3,
        duration_ms: null,
        prompt_tokens: null,
        completion_tokens: null,
      });

      await clock.advance(1500);
      held.release(completion('Price dropped.', { prompt_tokens: 40, completion_tokens: 9 }));
      await pending;

      expect(await usage()).toMatchObject([
        {
          called_at: START,
          result: 'OK',
          item_count: 3,
          duration_ms: 1500,
          prompt_tokens: 40,
          completion_tokens: 9,
        },
      ]);
    });

    it('stores null token counts for an answer with no usage object', async () => {
      llm.enqueue(completion('Price dropped.', null));

      await connectorFor().complete(REQUEST);

      expect(await usage()).toMatchObject([
        { result: 'OK', prompt_tokens: null, completion_tokens: null },
      ]);
    });

    it.each([
      ['TIMEOUT', hangLlm()],
      ['ERROR', raw(500, '{}')],
      ['INVALID_RESPONSE', completion('')],
    ])('stores the result %s of a failed call', async (result, answer) => {
      llm.enqueue(answer);

      await connectorFor({ LLM_TIMEOUT_MS: '100' }).complete(REQUEST);

      expect(await usage()).toMatchObject([{ result, duration_ms: 0 }]);
    });

    it('stores one record for each call', async () => {
      llm.enqueue(completion('One.'), raw(500, '{}'), completion('Three.'));
      const connector = connectorFor();

      for (let i = 0; i < 3; i += 1) {
        await connector.complete(REQUEST);
      }

      expect((await usage()).map((row) => row.result)).toEqual(['OK', 'ERROR', 'OK']);
    });

    it('keeps the result null when the caller stops the call (R6.24)', async () => {
      const held = llm.hold();
      const controller = new AbortController();
      const pending = connectorFor().complete(REQUEST, controller.signal);
      await held.arrived;

      controller.abort();
      await pending;

      expect(await usage()).toMatchObject([{ result: null, duration_ms: null }]);
    });

    it('makes no request when the usage record cannot be stored', async () => {
      await knex.schema.renameTable('llm_usage', 'llm_usage_moved');
      try {
        await expect(connectorFor().complete(REQUEST)).rejects.toThrow();
        expect(llm.requests).toEqual([]);
      } finally {
        await knex.schema.renameTable('llm_usage_moved', 'llm_usage');
      }
    });
  });
});
