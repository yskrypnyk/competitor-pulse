/** The validated configuration of the backend (R10.4). */
export interface AppConfig {
  readonly port: number;
  readonly databaseUrl: string;
  readonly sourceBaseUrl: string;
  readonly pollIntervalSeconds: number;
  readonly quietPollIntervalSeconds: number;
  readonly quietAfterHours: number;
  readonly sourceMaxRps: number;
  readonly sourceTimeoutMs: number;
  readonly llmBaseUrl: string;
  readonly llmApiKey: string;
  readonly llmModel: string;
  readonly llmTimeoutMs: number;
  readonly llmMaxAttempts: number;
  readonly llmBatchSize: number;
  readonly llmDailyCap: number;
  readonly llmCapWaitHours: number;
  readonly retentionDays: number;
}

/** Injection token for the `AppConfig` value. */
export const APP_CONFIG = Symbol('APP_CONFIG');
