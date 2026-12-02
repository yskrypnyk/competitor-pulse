import { Module } from '@nestjs/common';
import { CompetitorService } from './competitor.service';

@Module({
  providers: [CompetitorService],
  exports: [CompetitorService],
})
export class CompetitorModule {}
