import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../../common/time/clock.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { SyncRunRecorder } from '../../application/ports/sync-run.recorder.port.js';
import type { SyncKind, SyncRunResult } from '../../domain/sync.js';

/**
 * `sync_job` agrupa las ejecuciones por tipo (global, sin competición): los jobs de la Fase 3
 * recorren todas las competiciones seguidas en una sola ejecución.
 */
@Injectable()
export class PrismaSyncRunRecorder implements SyncRunRecorder {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async start(kind: SyncKind): Promise<string> {
    const job =
      (await this.prisma.syncJob.findFirst({
        where: { kind, competitionId: null, seasonId: null },
        select: { id: true },
      })) ?? (await this.prisma.syncJob.create({ data: { kind }, select: { id: true } }));
    const run = await this.prisma.syncRun.create({
      data: { syncJobId: job.id, status: 'running', startedAt: this.clock.now() },
      select: { id: true },
    });
    return run.id;
  }

  async finish(runId: string, result: SyncRunResult): Promise<void> {
    await this.prisma.syncRun.update({
      where: { id: runId },
      data: {
        status: result.status,
        requestsUsed: result.requestsUsed,
        recordsUpserted: result.recordsUpserted,
        error: result.error,
        finishedAt: this.clock.now(),
      },
    });
  }
}
