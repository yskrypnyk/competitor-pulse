import { Module } from '@nestjs/common';
import { PollingModule } from '../polling/polling.module';
import { StatusService } from './status.service';

/** The state of the background work (R8.8). */
@Module({
  imports: [PollingModule],
  providers: [StatusService],
  exports: [StatusService],
})
export class StatusModule {}
