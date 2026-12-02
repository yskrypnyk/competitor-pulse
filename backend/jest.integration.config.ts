import type { Config } from 'jest';

// The acceptance tests in `test/acceptance`: the HTTP application and a real PostgreSQL in a
// container. The global setup starts one container for the full run.
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/acceptance/**/*.int-spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
  globalSetup: '<rootDir>/test/utils/database/global-setup.ts',
  globalTeardown: '<rootDir>/test/utils/database/global-teardown.ts',
  testTimeout: 30_000,
};

export default config;
