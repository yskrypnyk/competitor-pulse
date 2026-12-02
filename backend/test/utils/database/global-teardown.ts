import { testGlobals } from './test-globals';

export default async function globalTeardown(): Promise<void> {
  await testGlobals.postgresContainer?.stop();
  testGlobals.postgresContainer = undefined;
}
