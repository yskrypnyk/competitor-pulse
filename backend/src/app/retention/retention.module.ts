import { Module } from '@nestjs/common';
import { RetentionService } from './retention.service';

/** The hourly removal of old history (R7.2, R11.9). */
@Module({
  providers: [RetentionService],
  exports: [RetentionService],
})
export class RetentionModule {}
