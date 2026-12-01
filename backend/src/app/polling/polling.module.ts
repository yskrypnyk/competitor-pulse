import { Module } from '@nestjs/common';
import { SourceModule } from '../../infra/source/source.module';
import { PollService } from './poll.service';
import { PollingScheduler } from './polling-scheduler.service';

/** Polling: the scheduler loop and the poll transaction (R2, R3, R5). */
@Module({
  imports: [SourceModule],
  providers: [PollService, PollingScheduler],
  exports: [PollService, PollingScheduler],
})
export class PollingModule {}
