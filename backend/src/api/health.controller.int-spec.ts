import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../app.module';
import { loadConfig } from '../infra/config/config';
import { configureApp } from './common/configure-app';

describe('HealthController', () => {
  let app: INestApplication<Server>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.forRoot(loadConfig({}))],
    }).compile();
    app = configureApp(moduleRef.createNestApplication<INestApplication<Server>>());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health answers 200', async () => {
    const response = await request(app.getHttpServer()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'OK' });
  });

  it('GET /health answers 404, because all routes have the /api prefix', async () => {
    const response = await request(app.getHttpServer()).get('/health');

    expect(response.status).toBe(404);
  });
});
