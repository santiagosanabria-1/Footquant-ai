import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { HealthProbe } from '../../application/ports/health-probe.port.js';
import { raceWithSignal } from './race-with-signal.js';

@Injectable()
export class PostgresProbe implements HealthProbe {
  readonly name = 'database';

  constructor(private readonly prisma: PrismaService) {}

  async check(signal: AbortSignal): Promise<void> {
    await raceWithSignal(this.prisma.$queryRaw`SELECT 1`, signal);
  }
}
