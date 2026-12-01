import { Module } from '@nestjs/common';
import { LlmModule } from '../../infra/llm/llm.module';
import { SummaryWorker } from './summary-worker.service';

/** Summary work: the worker loop that asks the LLM to explain each change (R6). */
@Module({
  imports: [LlmModule],
  providers: [SummaryWorker],
  exports: [SummaryWorker],
})
export class SummaryModule {}
