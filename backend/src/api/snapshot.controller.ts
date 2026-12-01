import { Controller, Get, Param, Query } from '@nestjs/common';
import { SnapshotService } from '../app/snapshot/snapshot.service';
import { parseListSnapshotsQuery } from './dto/list-snapshots-query.dto';
import { type SnapshotResponse, toSnapshotResponse } from './dto/snapshot.dto';

@Controller('competitors/:id/snapshots')
export class SnapshotController {
  constructor(private readonly snapshots: SnapshotService) {}

  /** R8.5 to R8.7. */
  @Get()
  async list(
    @Param('id') id: string,
    @Query() query: Record<string, unknown>,
  ): Promise<SnapshotResponse[]> {
    const { limit, before } = parseListSnapshotsQuery(query);
    const snapshots = await this.snapshots.list({ id, limit, before });
    return snapshots.map(toSnapshotResponse);
  }
}
