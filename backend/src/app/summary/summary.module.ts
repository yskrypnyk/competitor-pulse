import { Module } from '@nestjs/common';
import { LlmModule } from '../../infra/llm/llm.module';
import { SummaryWorker } from './summary-worker.service';

@Module({
  imports: [LlmModule],
  providers: [SummaryWorker],
  exports: [SummaryWorker],
})
export class SummaryModule {}
