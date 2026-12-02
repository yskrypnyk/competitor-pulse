import { Controller, Get } from '@nestjs/common';
import { StatusService } from '../app/status/status.service';
import type { SystemStatus } from '../domain/value-objects';

@Controller('status')
export class StatusController {
  constructor(private readonly statuses: StatusService) {}

  @Get()
  status(): Promise<SystemStatus> {
    return this.statuses.status();
  }
}
