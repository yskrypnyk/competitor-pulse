import { Module } from '@nestjs/common';
import { HttpSourceClient } from './http-source-client';
import { RateGate } from './rate-gate';

/** The connection to the source: the HTTP client and the rate gate of its requests. */
@Module({
  providers: [HttpSourceClient, RateGate],
  exports: [HttpSourceClient, RateGate],
})
export class SourceModule {}
