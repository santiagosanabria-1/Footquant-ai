import { Module } from '@nestjs/common';
import { GetDashboardOverviewUseCase } from './application/get-dashboard-overview.use-case.js';
import { FIXTURE_READ_REPOSITORY } from './application/ports/fixture-read.repository.port.js';
import { DashboardController } from './infrastructure/http/dashboard.controller.js';
import { PrismaFixtureReadRepository } from './infrastructure/persistence/prisma-fixture-read.repository.js';

@Module({
  controllers: [DashboardController],
  providers: [
    { provide: FIXTURE_READ_REPOSITORY, useClass: PrismaFixtureReadRepository },
    GetDashboardOverviewUseCase,
  ],
})
export class FootballModule {}
