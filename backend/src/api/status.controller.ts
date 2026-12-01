import { Controller, Get } from '@nestjs/common';
import { StatusService } from '../app/status/status.service';
import { type StatusResponse, toStatusResponse } from './dto/status.dto';

@Controller('status')
export class StatusController {
  constructor(private readonly statuses: StatusService) {}

  /** R8.8. */
  @Get()
  async status(): Promise<StatusResponse> {
    return toStatusResponse(await this.statuses.status());
  }
}
