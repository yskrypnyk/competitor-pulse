import { Module } from '@nestjs/common';
import { HttpSourceClient } from './http-source-client';
import { RateGate } from './rate-gate';

@Module({
  providers: [HttpSourceClient, RateGate],
  exports: [HttpSourceClient, RateGate],
})
export class SourceModule {}
