import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type {
  ApiUsageReadRepository,
  DailyUsage,
  RequestLogGroup,
  SyncRunRow,
} from '../../application/ports/api-usage.read-repository.port.js';

const DAY_MS = 24 * 3600 * 1000;

@Injectable()
export class PrismaApiUsageReadRepository implements ApiUsageReadRepository {
  constructor(private readonly prisma: PrismaService) {}

  async dailyHistory(provider: string, days: number, until: Date): Promise<DailyUsage[]> {
    const from = new Date(until.getTime() - (days - 1) * DAY_MS);
    from.setUTCHours(0, 0, 0, 0);
    return this.prisma.quotaUsageDaily.findMany({
      where: { provider, usageDate: { gte: from, lte: until } },
      orderBy: { usageDate: 'desc' },
      select: { usageDate: true, used: true, limit: true },
    }).then((rows) => rows.map((row) => ({ day: row.usageDate, used: row.used, limit: row.limit })));
  }

  async requestLogGroups(provider: string, since: Date): Promise<RequestLogGroup[]> {
    // Agrupado en la base de datos (usa el índice provider+endpoint+requested_at).
    const groups = await this.prisma.apiRequestLog.groupBy({
      by: ['endpoint', 'fromCache', 'errorCode'],
      where: { provider, requestedAt: { gte: since } },
      _count: { _all: true },
      _sum: { quotaCost: true },
    });
    return groups.map((group) => ({
      endpoint: group.endpoint,
      fromCache: group.fromCache,
      failed: group.errorCode !== null,
      count: group._count._all,
      quotaCost: group._sum.quotaCost ?? 0,
    }));
  }

  async recentRuns(limit: number): Promise<SyncRunRow[]> {
    const rows = await this.prisma.syncRun.findMany({
      orderBy: { startedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        status: true,
        startedAt: true,
        finishedAt: true,
        requestsUsed: true,
        recordsUpserted: true,
        error: true,
        syncJob: { select: { kind: true } },
      },
    });
    return rows.map(({ syncJob, ...row }) => ({ ...row, kind: syncJob.kind }));
  }
}
