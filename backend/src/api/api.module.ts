import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { CompetitorModule } from '../app/competitor/competitor.module';
import { SnapshotModule } from '../app/snapshot/snapshot.module';
import { StatusModule } from '../app/status/status.module';
import { DomainErrorFilter } from './common/domain-error.filter';
import { CompetitorController } from './competitor.controller';
import { HealthController } from './health.controller';
import { SnapshotController } from './snapshot.controller';
import { StatusController } from './status.controller';

/** The HTTP API (R8): the controllers and the error answers. */
@Module({
  imports: [CompetitorModule, SnapshotModule, StatusModule],
  controllers: [HealthController, CompetitorController, SnapshotController, StatusController],
  providers: [{ provide: APP_FILTER, useClass: DomainErrorFilter }],
})
export class ApiModule {}
