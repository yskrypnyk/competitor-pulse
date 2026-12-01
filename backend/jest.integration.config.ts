import type { Config } from 'jest';

// Integration tests: the HTTP application and a real PostgreSQL in a container.
// Each test is next to its file (`*.int-spec.ts`). The acceptance tests are in `test/acceptance`.
// The global setup starts one container for the full run.
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.int-spec.ts', '<rootDir>/test/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  globalSetup: '<rootDir>/test/utils/database/global-setup.ts',
  globalTeardown: '<rootDir>/test/utils/database/global-teardown.ts',
  testTimeout: 30_000,
};

export default config;
