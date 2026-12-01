import { Module } from '@nestjs/common';
import { SnapshotService } from './snapshot.service';

/** The timeline of a competitor. */
@Module({
  providers: [SnapshotService],
  exports: [SnapshotService],
})
export class SnapshotModule {}
