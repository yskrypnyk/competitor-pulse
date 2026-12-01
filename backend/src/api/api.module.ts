import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { CompetitorModule } from '../app/competitor/competitor.module';
import { SnapshotModule } from '../app/snapshot/snapshot.module';
import { DomainErrorFilter } from './common/domain-error.filter';
import { CompetitorController } from './competitor.controller';
import { HealthController } from './health.controller';
import { SnapshotController } from './snapshot.controller';

/** The HTTP API (R8): the controllers and the error answers. */
@Module({
  imports: [CompetitorModule, SnapshotModule],
  controllers: [HealthController, CompetitorController, SnapshotController],
  providers: [{ provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class ApiModule {}
