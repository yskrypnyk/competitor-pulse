import { Test } from '@nestjs/testing';
import { CLOCK, type Clock } from '../../domain/interfaces/clock.interface';
import { FakeClock } from '../../../test/utils/fakers/fake-clock';
import { ClockModule } from './clock.module';
import { SystemClock } from './system-clock';

describe('ClockModule', () => {
  it('gives the system clock under the CLOCK token', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [ClockModule] }).compile();

    expect(moduleRef.get<Clock>(CLOCK)).toBeInstanceOf(SystemClock);
  });

  it('lets a test replace the clock with a fake clock', async () => {
    const fakeClock = new FakeClock(new Date('2026-09-10T12:00:00.000Z'));
    const moduleRef = await Test.createTestingModule({ imports: [ClockModule] })
      .overrideProvider(CLOCK)
      .useValue(fakeClock)
      .compile();

    expect(moduleRef.get<Clock>(CLOCK).now()).toEqual(new Date('2026-09-10T12:00:00.000Z'));
  });
});
