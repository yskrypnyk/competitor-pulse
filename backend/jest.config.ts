import type { Config } from 'jest';

// Unit tests: no database and no network. Each test is next to its file (`*.spec.ts`).
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.spec.ts', '<rootDir>/test/**/*.spec.ts'],
  transform: { '^.+\\.ts$': 'ts-jest' },
};

export default config;
