import { ConfigError, loadConfig, readDatabaseUrl } from './config';

/** Runs `loadConfig` and returns the `ConfigError` that it throws. */
function configErrorOf(env: Record<string, string | undefined>): ConfigError {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) {
      return error;
    }
    throw error;
  }
  throw new Error('loadConfig did not throw');
}

describe('loadConfig', () => {
  describe('default values (R10.4)', () => {
    const config = loadConfig({});

    it.each([
      ['sourceBaseUrl', 'http://localhost:4002'],
      ['pollIntervalSeconds', 900],
      ['quietPollIntervalSeconds', 900],
      ['quietAfterHours', 24],
      ['sourceMaxRps', 4],
      ['sourceTimeoutMs', 10000],
      ['llmBaseUrl', 'http://localhost:4001/v1'],
      ['llmApiKey', 'mock'],
      ['llmModel', 'mock-llm'],
      ['llmTimeoutMs', 15000],
      ['llmMaxAttempts', 3],
      ['llmBatchSize', 1],
      ['llmDailyCap', 2000],
      ['llmCapWaitHours', 48],
      ['retentionDays', 90],
    ] as const)('%s is %p', (key, expected) => {
      expect(config[key]).toBe(expected);
    });

    it('has a default for the two variables that are not in R10.4', () => {
      expect(config.port).toBe(3000);
      expect(config.databaseUrl).toBe(
        'postgres://competitorpulse:competitorpulse@localhost:5432/competitorpulse',
      );
    });

    it('uses the default for a variable that is set to an empty text', () => {
      expect(loadConfig({ POLL_INTERVAL_SECONDS: '' }).pollIntervalSeconds).toBe(900);
    });
  });

  describe('values from the environment', () => {
    it('reads each variable', () => {
      const config = loadConfig({
        PORT: '3100',
        DATABASE_URL: 'postgres://user:secret@db:5432/pulse',
        SOURCE_BASE_URL: 'http://listing-source:4002',
        POLL_INTERVAL_SECONDS: '60',
        QUIET_POLL_INTERVAL_SECONDS: '1800',
        QUIET_AFTER_HOURS: '12',
        SOURCE_MAX_RPS: '2',
        SOURCE_TIMEOUT_MS: '5000',
        LLM_BASE_URL: 'https://api.openai.com/v1',
        LLM_API_KEY: 'key-1',
        LLM_MODEL: 'model-1',
        LLM_TIMEOUT_MS: '20000',
        LLM_MAX_ATTEMPTS: '5',
        LLM_BATCH_SIZE: '5',
        LLM_DAILY_CAP: '100',
        LLM_CAP_WAIT_HOURS: '24',
        RETENTION_DAYS: '30',
      });

      expect(config).toEqual({
        port: 3100,
        databaseUrl: 'postgres://user:secret@db:5432/pulse',
        sourceBaseUrl: 'http://listing-source:4002',
        pollIntervalSeconds: 60,
        quietPollIntervalSeconds: 1800,
        quietAfterHours: 12,
        sourceMaxRps: 2,
        sourceTimeoutMs: 5000,
        llmBaseUrl: 'https://api.openai.com/v1',
        llmApiKey: 'key-1',
        llmModel: 'model-1',
        llmTimeoutMs: 20000,
        llmMaxAttempts: 5,
        llmBatchSize: 5,
        llmDailyCap: 100,
        llmCapWaitHours: 24,
        retentionDays: 30,
      });
    });

    it('ignores variables that are not in the schema', () => {
      expect(loadConfig({ PATH: '/usr/bin', HOME: '/root' })).toEqual(loadConfig({}));
    });
  });

  describe('QUIET_POLL_INTERVAL_SECONDS (R2.1c)', () => {
    it('takes the value of POLL_INTERVAL_SECONDS if it is not set', () => {
      const config = loadConfig({ POLL_INTERVAL_SECONDS: '60' });

      expect(config.pollIntervalSeconds).toBe(60);
      expect(config.quietPollIntervalSeconds).toBe(60);
    });

    it('keeps its own value if it is set', () => {
      const config = loadConfig({
        POLL_INTERVAL_SECONDS: '60',
        QUIET_POLL_INTERVAL_SECONDS: '120',
      });

      expect(config.quietPollIntervalSeconds).toBe(120);
    });
  });

  describe('LLM_BATCH_SIZE (R6.8)', () => {
    it.each(['1', '2', '5'])('accepts %s', (value) => {
      expect(loadConfig({ LLM_BATCH_SIZE: value }).llmBatchSize).toBe(Number(value));
    });

    it.each(['0', '6', '1.5', '-1'])('does not accept %s', (value) => {
      expect(configErrorOf({ LLM_BATCH_SIZE: value }).variables).toEqual(['LLM_BATCH_SIZE']);
    });
  });

  describe('SOURCE_MAX_RPS', () => {
    it('accepts 4.5', () => {
      expect(loadConfig({ SOURCE_MAX_RPS: '4.5' }).sourceMaxRps).toBe(4.5);
    });

    it('accepts a number between 0 and 1', () => {
      expect(loadConfig({ SOURCE_MAX_RPS: '0.5' }).sourceMaxRps).toBe(0.5);
    });

    it.each(['0', '0.0', '-1', 'fast'])('does not accept %s', (value) => {
      expect(configErrorOf({ SOURCE_MAX_RPS: value }).variables).toEqual(['SOURCE_MAX_RPS']);
    });
  });

  describe('LLM_DAILY_CAP', () => {
    it('accepts 0, which permits no LLM call', () => {
      expect(loadConfig({ LLM_DAILY_CAP: '0' }).llmDailyCap).toBe(0);
    });
  });

  describe('invalid values (R10.4a)', () => {
    it.each([
      ['PORT', '0'],
      ['PORT', '65536'],
      ['DATABASE_URL', 'mysql://localhost/pulse'],
      ['DATABASE_URL', 'not a url'],
      ['SOURCE_BASE_URL', 'not a url'],
      ['SOURCE_BASE_URL', 'ftp://localhost:4002'],
      ['POLL_INTERVAL_SECONDS', 'abc'],
      ['POLL_INTERVAL_SECONDS', '0'],
      ['POLL_INTERVAL_SECONDS', '-5'],
      ['POLL_INTERVAL_SECONDS', '1.5'],
      ['POLL_INTERVAL_SECONDS', '1e3'],
      ['POLL_INTERVAL_SECONDS', '0x10'],
      ['POLL_INTERVAL_SECONDS', ' '],
      ['QUIET_POLL_INTERVAL_SECONDS', '0'],
      ['QUIET_AFTER_HOURS', '0'],
      ['SOURCE_TIMEOUT_MS', '0'],
      ['LLM_BASE_URL', 'localhost:4001'],
      ['LLM_TIMEOUT_MS', 'soon'],
      ['LLM_MAX_ATTEMPTS', '0'],
      ['LLM_DAILY_CAP', '-1'],
      ['LLM_CAP_WAIT_HOURS', '0'],
      ['RETENTION_DAYS', '0'],
      ['RETENTION_DAYS', '99999999999999999999'],
    ])('%s=%p gives an error that names the variable', (name, value) => {
      const error = configErrorOf({ [name]: value });

      expect(error.variables).toEqual([name]);
      expect(error.message).toContain(name);
    });

    it('names each invalid variable when there are two', () => {
      const error = configErrorOf({ LLM_BATCH_SIZE: '6', SOURCE_MAX_RPS: '0' });

      expect(error.variables).toEqual(['SOURCE_MAX_RPS', 'LLM_BATCH_SIZE']);
      expect(error.message).toContain('SOURCE_MAX_RPS');
      expect(error.message).toContain('LLM_BATCH_SIZE');
    });

    it('does not put the value of a variable into the message', () => {
      const error = configErrorOf({ DATABASE_URL: 'mysql://user:secret-password@db/pulse' });

      expect(error.message).not.toContain('secret-password');
    });
  });
});

describe('readDatabaseUrl', () => {
  it('gives the default if DATABASE_URL is not set or is an empty text', () => {
    expect(readDatabaseUrl({})).toBe(loadConfig({}).databaseUrl);
    expect(readDatabaseUrl({ DATABASE_URL: '' })).toBe(loadConfig({}).databaseUrl);
  });

  it('gives the value of DATABASE_URL', () => {
    expect(readDatabaseUrl({ DATABASE_URL: 'postgresql://user:secret@db:5432/pulse' })).toBe(
      'postgresql://user:secret@db:5432/pulse',
    );
  });

  it('does not examine the other variables', () => {
    expect(readDatabaseUrl({ LLM_BATCH_SIZE: '6' })).toBe(loadConfig({}).databaseUrl);
  });

  it('gives an error that names the variable if the value is not valid', () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: 'not a url' })).toThrow(ConfigError);
    expect(() => readDatabaseUrl({ DATABASE_URL: 'not a url' })).toThrow(/DATABASE_URL/);
  });
});
