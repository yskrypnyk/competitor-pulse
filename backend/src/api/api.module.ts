import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { CompetitorModule } from '../app/competitor/competitor.module';
import { DomainErrorFilter } from './common/domain-error.filter';
import { CompetitorController } from './competitor.controller';
import { HealthController } from './health.controller';

/** The HTTP API (R8): the controllers and the error answers. */
@Module({
  imports: [CompetitorModule],
  controllers: [HealthController, CompetitorController],
  providers: [{ provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class ApiModule {}
