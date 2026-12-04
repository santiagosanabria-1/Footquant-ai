import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DashboardOverview } from '@footquant/validation';
import { RequirePermissions } from '../../../identity/infrastructure/http/access.decorators.js';
import { GetDashboardOverviewUseCase } from '../../application/get-dashboard-overview.use-case.js';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly overview: GetDashboardOverviewUseCase) {}

  @Get('overview')
  @RequirePermissions('football:read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Próximos partidos y resultados recientes almacenados.' })
  get(): Promise<DashboardOverview> {
    return this.overview.execute();
  }
}
