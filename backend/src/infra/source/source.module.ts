import { Module } from '@nestjs/common';
import { SOURCE_CLIENT } from '../../domain/interfaces/source-client.interface';
import { HttpSourceClient } from './http-source-client';
import { RateGate } from './rate-gate';

/** The connection to the source: the HTTP client and the rate gate of its requests. */
@Module({
  providers: [{ provide: SOURCE_CLIENT, useClass: HttpSourceClient }, RateGate],
  exports: [SOURCE_CLIENT, RateGate],
})
export class SourceModule {}
