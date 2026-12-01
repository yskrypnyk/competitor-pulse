import { z } from 'zod';
import type { AppConfig } from '../../domain/interfaces/app-config.interface';

/** A whole number in decimal digits. This refuses `1e3`, `0x10`, `1.5` and `-1`. */
function integer(min: number, max: number = Number.MAX_SAFE_INTEGER): z.ZodType<number, string> {
  return z
    .string()
    .regex(/^\d+$/, 'must be a whole number')
    .transform(Number)
    .pipe(
      z
        .number()
        .int('must be a whole number')
        .min(min, `must be ${min} or more`)
        .max(max, `must be ${max} or less`),
    );
}

/** A decimal number that is more than 0, for example `4` or `4.5`. */
function positiveDecimal(): z.ZodType<number, string> {
  return z
    .string()
    .regex(/^\d+(\.\d+)?$/, 'must be a number')
    .transform(Number)
    .pipe(z.number().positive('must be more than 0'));
}

function httpUrl(): z.ZodType<string, string> {
  return z.url({ protocol: /^https?$/, error: 'must be an http or https address' });
}

/**
 * The environment variables of the backend (R10.4).
 * `PORT` and `DATABASE_URL` are not in the table of R10.4. The backend needs them to start.
 */
const environmentSchema = z.object({
  PORT: integer(1, 65535).default(3000),
  DATABASE_URL: z
    .url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres address' })
    .default('postgres://competitorpulse:competitorpulse@localhost:5432/competitorpulse'),
  SOURCE_BASE_URL: httpUrl().default('http://localhost:4002'),
  POLL_INTERVAL_SECONDS: integer(1).default(900),
  // No default here: R2.1c gives it the value of POLL_INTERVAL_SECONDS.
  QUIET_POLL_INTERVAL_SECONDS: integer(1).optional(),
  QUIET_AFTER_HOURS: integer(1).default(24),
  SOURCE_MAX_RPS: positiveDecimal().default(4),
  SOURCE_TIMEOUT_MS: integer(1).default(10000),
  LLM_BASE_URL: httpUrl().default('http://localhost:4001/v1'),
  LLM_API_KEY: z.string().default('mock'),
  LLM_MODEL: z.string().default('mock-llm'),
  LLM_TIMEOUT_MS: integer(1).default(15000),
  LLM_MAX_ATTEMPTS: integer(1).default(3),
  LLM_BATCH_SIZE: integer(1, 5).default(1),
  // 0 is valid: it permits no LLM call.
  LLM_DAILY_CAP: integer(0).default(2000),
  LLM_CAP_WAIT_HOURS: integer(1).default(48),
  RETENTION_DAYS: integer(1).default(90),
});

type EnvironmentName = keyof z.input<typeof environmentSchema>;

const ENVIRONMENT_NAMES: readonly EnvironmentName[] = environmentSchema.keyof().options;

export interface ConfigProblem {
  readonly variable: string;
  readonly reason: string;
}

/** One or more environment variables have a value that is not valid (R10.4a). */
export class ConfigError extends Error {
  /** The names of the variables that are not valid, in the order of the schema. */
  readonly variables: readonly string[];

  constructor(readonly problems: readonly ConfigProblem[]) {
    // The message has the names and the reasons only. A value can be a secret.
    super(
      [
        'Invalid configuration:',
        ...problems.map((problem) => `  ${problem.variable}: ${problem.reason}`),
      ].join('\n'),
    );
    this.name = 'ConfigError';
    this.variables = [...new Set(problems.map((problem) => problem.variable))];
  }
}

function toProblems(error: z.ZodError, fallbackVariable?: EnvironmentName): ConfigProblem[] {
  return error.issues.map((issue) => ({
    variable: String(issue.path[0] ?? fallbackVariable),
    reason: issue.message,
  }));
}

/**
 * Reads and validates `DATABASE_URL` only.
 * The migration command uses it, because that command needs no other variable.
 */
export function readDatabaseUrl(env: Readonly<Record<string, string | undefined>>): string {
  const value = env.DATABASE_URL;
  const result = environmentSchema.shape.DATABASE_URL.safeParse(value === '' ? undefined : value);
  if (!result.success) {
    throw new ConfigError(toProblems(result.error, 'DATABASE_URL'));
  }
  return result.data;
}

/**
 * Reads and validates the configuration (R10.4).
 * A variable that is not set, or that is set to an empty text, gets its default value.
 * Throws a `ConfigError` that names each variable that is not valid.
 */
export function loadConfig(env: Readonly<Record<string, string | undefined>>): AppConfig {
  const input: Partial<Record<EnvironmentName, string>> = {};
  for (const name of ENVIRONMENT_NAMES) {
    const value = env[name];
    if (value !== undefined && value !== '') {
      input[name] = value;
    }
  }

  const result = environmentSchema.safeParse(input);
  if (!result.success) {
    throw new ConfigError(toProblems(result.error));
  }

  const values = result.data;
  return {
    port: values.PORT,
    databaseUrl: values.DATABASE_URL,
    sourceBaseUrl: values.SOURCE_BASE_URL,
    pollIntervalSeconds: values.POLL_INTERVAL_SECONDS,
    quietPollIntervalSeconds: values.QUIET_POLL_INTERVAL_SECONDS ?? values.POLL_INTERVAL_SECONDS,
    quietAfterHours: values.QUIET_AFTER_HOURS,
    sourceMaxRps: values.SOURCE_MAX_RPS,
    sourceTimeoutMs: values.SOURCE_TIMEOUT_MS,
    llmBaseUrl: values.LLM_BASE_URL,
    llmApiKey: values.LLM_API_KEY,
    llmModel: values.LLM_MODEL,
    llmTimeoutMs: values.LLM_TIMEOUT_MS,
    llmMaxAttempts: values.LLM_MAX_ATTEMPTS,
    llmBatchSize: values.LLM_BATCH_SIZE,
    llmDailyCap: values.LLM_DAILY_CAP,
    llmCapWaitHours: values.LLM_CAP_WAIT_HOURS,
    retentionDays: values.RETENTION_DAYS,
  };
}
