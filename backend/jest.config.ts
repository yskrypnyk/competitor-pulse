import type { Config } from 'jest';

// Unit tests of the domain rules: no database and no network. Each test is next to its file
// (`*.spec.ts`).
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
};

export default config;
