import { Global, Module } from '@nestjs/common';
import { CLOCK } from '../../domain/interfaces/clock.interface';
import { SystemClock } from './system-clock';

/** Gives the system clock to all modules. A test replaces the `CLOCK` provider with a fake clock. */
@Global()
@Module({
  providers: [{ provide: CLOCK, useClass: SystemClock }],
  exports: [CLOCK],
})
export class ClockModule {}
