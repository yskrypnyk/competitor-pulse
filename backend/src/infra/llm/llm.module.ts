import { Module } from '@nestjs/common';
import { LLM_CONNECTOR } from '../../domain/interfaces/llm-connector.interface';
import { HttpLlmConnector } from './http-llm-connector';

@Module({
  providers: [{ provide: LLM_CONNECTOR, useClass: HttpLlmConnector }],
  exports: [LLM_CONNECTOR],
})
export class LlmModule {}
