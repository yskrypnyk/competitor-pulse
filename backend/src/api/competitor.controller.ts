import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CompetitorService } from '../app/competitor/competitor.service';
import { SnapshotService } from '../app/snapshot/snapshot.service';
import { type AddCompetitorResponse, idOfAddCompetitorBody } from './dto/add-competitor.dto';
import { type CompetitorResponse, toCompetitorResponse } from './dto/competitor.dto';
import { type RecentChangesResponse, toRecentChangesResponse } from './dto/recent-changes.dto';

@Controller('competitors')
export class CompetitorController {
  constructor(
    private readonly competitors: CompetitorService,
    private readonly snapshots: SnapshotService,
  ) {}

  @Get()
  async list(): Promise<CompetitorResponse[]> {
    const overviews = await this.competitors.list();
    return overviews.map(toCompetitorResponse);
  }

  @Post()
  async add(@Body() body: unknown): Promise<AddCompetitorResponse> {
    const competitor = await this.competitors.add(idOfAddCompetitorBody(body));
    return { id: competitor.publicId };
  }

  @Get(':id/recent-changes')
  async recentChanges(@Param('id') id: string): Promise<RecentChangesResponse> {
    return toRecentChangesResponse(await this.snapshots.recentChanges({ id }));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.competitors.remove(id);
  }
}
