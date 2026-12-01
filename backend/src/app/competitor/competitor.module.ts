import { Module } from '@nestjs/common';
import { CompetitorService } from './competitor.service';

/** Tracking: add, list and remove competitors. */
@Module({
  providers: [CompetitorService],
  exports: [CompetitorService],
})
export class CompetitorModule {}
