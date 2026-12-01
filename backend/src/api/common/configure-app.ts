import type { INestApplication } from '@nestjs/common';

/** All routes of the backend start with this prefix. */
export const API_PREFIX = 'api';

/**
 * Applies the HTTP settings that the server and the tests share,
 * so that the tests use the same routes as the server.
 */
export function configureApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix(API_PREFIX);
  return app;
}
