import { Controller, Get } from '@nestjs/common';

export interface HealthResponse {
  status: 'OK';
}

@Controller('health')
export class HealthController {
  @Get()
  getHealth(): HealthResponse {
    return { status: 'OK' };
  }
}
