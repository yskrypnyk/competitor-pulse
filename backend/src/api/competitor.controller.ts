import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { CompetitorService } from '../app/competitor/competitor.service';
import { type AddCompetitorResponse, idOfAddCompetitorBody } from './dto/add-competitor.dto';
import { type CompetitorResponse, toCompetitorResponse } from './dto/competitor.dto';

@Controller('competitors')
export class CompetitorController {
  constructor(private readonly competitors: CompetitorService) {}

  /** R8.1. */
  @Get()
  async list(): Promise<CompetitorResponse[]> {
    const overviews = await this.competitors.list();
    return overviews.map(toCompetitorResponse);
  }

  /** R8.3. Nest answers `201` for a POST. */
  @Post()
  async add(@Body() body: unknown): Promise<AddCompetitorResponse> {
    const competitor = await this.competitors.add(idOfAddCompetitorBody(body));
    return { id: competitor.publicId };
  }

  /** R8.4. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string): Promise<void> {
    await this.competitors.remove(id);
  }
}
