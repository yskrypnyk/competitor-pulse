import { Controller, Get } from '@nestjs/common';

export interface HealthResponse {
  status: 'OK';
}

/** Tells a caller that the HTTP server of the backend is up. */
@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'OK' };
  }
}
