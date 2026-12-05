import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ApiUsage } from '@footquant/validation';
import { RequirePermissions } from '../../../identity/infrastructure/http/access.decorators.js';
import { GetApiUsageUseCase } from '../../application/get-api-usage.use-case.js';

@ApiTags('admin')
@Controller('admin/api-usage')
export class ApiUsageController {
  constructor(private readonly usage: GetApiUsageUseCase) {}

  @Get()
  @RequirePermissions('admin:health:read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Consumo del proveedor deportivo: cuota, peticiones y sincronizaciones.' })
  get(): Promise<ApiUsage> {
    return this.usage.execute();
  }
}
