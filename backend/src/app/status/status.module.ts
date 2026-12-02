import { Module } from '@nestjs/common';
import { PollingModule } from '../polling/polling.module';
import { StatusService } from './status.service';

@Module({
  imports: [PollingModule],
  providers: [StatusService],
  exports: [StatusService],
})
export class StatusModule {}
