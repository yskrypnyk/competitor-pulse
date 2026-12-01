import { Module } from '@nestjs/common';
import { LLM_CONNECTOR } from '../../domain/interfaces/llm-connector.interface';
import { HttpLlmConnector } from './http-llm-connector';

/** The LLM connector module (R11.1). All LLM calls go through it. */
@Module({
  providers: [{ provide: LLM_CONNECTOR, useClass: HttpLlmConnector }],
  exports: [LLM_CONNECTOR],
})
export class LlmModule {}
