export const API_USAGE_READ_REPOSITORY = Symbol('API_USAGE_READ_REPOSITORY');

export interface DailyUsage {
  readonly day: Date;
  readonly used: number;
  readonly limit: number;
}

export interface RequestLogGroup {
  readonly endpoint: string;
  readonly fromCache: boolean;
  readonly failed: boolean;
  readonly count: number;
  readonly quotaCost: number;
}

export interface SyncRunRow {
  readonly id: string;
  readonly kind: string;
  readonly status: 'running' | 'succeeded' | 'partial' | 'failed' | 'skipped_quota';
  readonly startedAt: Date;
  readonly finishedAt: Date | null;
  readonly requestsUsed: number;
  readonly recordsUpserted: number;
  readonly error: string | null;
}

/** Lecturas del panel de consumo (solo lectura). */
export interface ApiUsageReadRepository {
  dailyHistory(provider: string, days: number, until: Date): Promise<DailyUsage[]>;
  requestLogGroups(provider: string, since: Date): Promise<RequestLogGroup[]>;
  recentRuns(limit: number): Promise<SyncRunRow[]>;
}
