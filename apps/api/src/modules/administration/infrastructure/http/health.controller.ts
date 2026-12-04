import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ReadinessReport } from '@footquant/types';
import type { Response } from 'express';
import { Public } from '../../../identity/infrastructure/http/access.decorators.js';
import { CheckReadinessUseCase } from '../../application/check-readiness.use-case.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly checkReadiness: CheckReadinessUseCase) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: el proceso responde.' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness: base de datos, Redis y motor estadístico responden.' })
  async ready(@Res({ passthrough: true }) res: Response): Promise<ReadinessReport> {
    const report = await this.checkReadiness.execute();
    res.status(report.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
