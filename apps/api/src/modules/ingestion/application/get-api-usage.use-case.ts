import { Inject, Injectable } from '@nestjs/common';
import type { ApiUsage, EndpointUsage } from '@footquant/validation';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { remainingFor } from '../domain/quota.js';
import {
  API_USAGE_READ_REPOSITORY,
  type ApiUsageReadRepository,
} from './ports/api-usage.read-repository.port.js';
import { QUOTA_LEDGER, type QuotaLedger } from './ports/quota-ledger.port.js';

export const API_USAGE_CONTEXT = Symbol('API_USAGE_CONTEXT');

/** Datos del proceso que no están en la base de datos. */
export interface ApiUsageContext {
  readonly provider: string;
  readonly apiKeyConfigured: boolean;
  readonly syncEnabled: boolean;
  circuitState(): ApiUsage['circuit'];
}

export const HISTORY_DAYS = 7;
export const RECENT_RUNS = 10;
const DAY_MS = 24 * 3600 * 1000;

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class GetApiUsageUseCase {
  constructor(
    @Inject(QUOTA_LEDGER) private readonly ledger: QuotaLedger,
    @Inject(API_USAGE_READ_REPOSITORY) private readonly repository: ApiUsageReadRepository,
    @Inject(API_USAGE_CONTEXT) private readonly context: ApiUsageContext,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<ApiUsage> {
    const now = this.clock.now();
    const { provider } = this.context;
    const [snapshot, history, groups, runs] = await Promise.all([
      this.ledger.snapshot(),
      this.repository.dailyHistory(provider, HISTORY_DAYS, now),
      this.repository.requestLogGroups(provider, new Date(now.getTime() - DAY_MS)),
      this.repository.recentRuns(RECENT_RUNS),
    ]);

    const byEndpoint = new Map<string, EndpointUsage>();
    for (const group of groups) {
      const current = byEndpoint.get(group.endpoint) ?? {
        endpoint: group.endpoint,
        attempts: 0,
        cacheHits: 0,
        errors: 0,
        quotaCost: 0,
      };
      byEndpoint.set(group.endpoint, {
        ...current,
        attempts: current.attempts + (group.fromCache ? 0 : group.count),
        cacheHits: current.cacheHits + (group.fromCache ? group.count : 0),
        errors: current.errors + (group.failed ? group.count : 0),
        quotaCost: current.quotaCost + group.quotaCost,
      });
    }
    const endpoints = [...byEndpoint.values()].sort(
      (a, b) => b.quotaCost - a.quotaCost || b.attempts - a.attempts || a.endpoint.localeCompare(b.endpoint),
    );
    const sum = (pick: (e: EndpointUsage) => number) => endpoints.reduce((total, e) => total + pick(e), 0);

    return {
      generatedAt: now.toISOString(),
      provider,
      apiKeyConfigured: this.context.apiKeyConfigured,
      syncEnabled: this.context.syncEnabled,
      circuit: this.context.circuitState(),
      quota: {
        day: isoDay(snapshot.day),
        used: snapshot.used,
        limit: snapshot.limit,
        reserved: snapshot.reserved,
        remainingNormal: remainingFor(snapshot, 'normal'),
        remainingHigh: remainingFor(snapshot, 'high'),
      },
      history: history.map((row) => ({ day: isoDay(row.day), used: row.used, limit: row.limit })),
      last24h: {
        attempts: sum((e) => e.attempts),
        cacheHits: sum((e) => e.cacheHits),
        errors: sum((e) => e.errors),
        quotaCost: sum((e) => e.quotaCost),
        byEndpoint: endpoints,
      },
      recentRuns: runs.map((run) => ({
        id: run.id,
        kind: run.kind,
        status: run.status,
        startedAt: run.startedAt.toISOString(),
        finishedAt: run.finishedAt?.toISOString() ?? null,
        requestsUsed: run.requestsUsed,
        recordsUpserted: run.recordsUpserted,
        error: run.error,
      })),
    };
  }
}
