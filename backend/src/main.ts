import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './api/common/configure-app';
import type { AppConfig } from './domain/interfaces/app-config.interface';
import { ConfigError, loadConfig } from './infra/config/config';

/** Reads the configuration. If a value is not valid, prints the variable names and stops (R10.4a). */
function loadConfigOrExit(): AppConfig {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

async function bootstrap(): Promise<void> {
  const config = loadConfigOrExit();
  const app = configureApp(await NestFactory.create(AppModule.forRoot(config)));
  app.enableShutdownHooks();
  await app.listen(config.port);
}

void bootstrap();
