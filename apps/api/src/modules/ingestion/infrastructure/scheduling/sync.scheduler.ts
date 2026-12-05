import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Queue, UnrecoverableError, Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../../../../config/env.js';
import { SyncUseCase } from '../../application/sync.use-case.js';
import { isSyncKind, type SyncKind, type SyncRunResult } from '../../domain/sync.js';

export const SYNC_QUEUE = 'fq-sync';

/**
 * Programación (cron UTC) alineada con el presupuesto Free (docs/API_INTEGRATION.md §5):
 * reconciliación horaria (gratis), competiciones semanal, calendario 2×/día, partidos del día
 * y detalle post-partido 4×/día, clasificaciones 1×/día.
 */
export const SYNC_SCHEDULES: Readonly<Record<SyncKind, string>> = {
  'quota-reconcile': '5 * * * *',
  competitions: '0 3 * * 1',
  'season-fixtures': '0 6,18 * * *',
  'day-fixtures': '30 */6 * * *',
  'fixture-details': '45 */6 * * *',
  standings: '0 9 * * *',
};

/** Convierte el resultado en el estado del job: un fallo se marca sin reintento de BullMQ. */
export async function processSyncJob(
  job: Pick<Job, 'name'>,
  sync: Pick<SyncUseCase, 'run'>,
): Promise<SyncRunResult> {
  if (!isSyncKind(job.name)) {
    throw new UnrecoverableError(`Tipo de sincronización desconocido: ${job.name}`);
  }
  const result = await sync.run(job.name);
  if (result.status === 'failed') {
    // El cliente HTTP ya reintenta; reintentar el job entero gastaría cuota otra vez.
    throw new UnrecoverableError(result.error ?? 'Sincronización fallida');
  }
  return result;
}

/**
 * Cola BullMQ con un worker de concurrencia 1 (orden y cuota predecibles). Solo arranca con
 * `SYNC_ENABLED=true` y API key; si no, no abre conexiones adicionales a Redis.
 */
@Injectable()
export class SyncScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SyncScheduler.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private readonly connections: Redis[] = [];

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly sync: SyncUseCase,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (!this.env.SYNC_ENABLED) {
      this.logger.log('Sincronización programada desactivada (SYNC_ENABLED=false)');
      return;
    }
    if (!this.env.API_FOOTBALL_KEY) {
      this.logger.warn('SYNC_ENABLED=true pero falta API_FOOTBALL_KEY: no se programan jobs');
      return;
    }
    // BullMQ exige `maxRetriesPerRequest: null` en sus conexiones.
    const connection = (): Redis => {
      const redis = new Redis(this.env.REDIS_URL, { maxRetriesPerRequest: null });
      this.connections.push(redis);
      return redis;
    };
    this.queue = new Queue(SYNC_QUEUE, { connection: connection() });
    for (const [kind, pattern] of Object.entries(SYNC_SCHEDULES)) {
      await this.queue.upsertJobScheduler(
        kind,
        { pattern, tz: 'UTC' },
        { name: kind, opts: { attempts: 1, removeOnComplete: 200, removeOnFail: 500 } },
      );
    }
    this.worker = new Worker(SYNC_QUEUE, (job) => processSyncJob(job, this.sync), {
      connection: connection(),
      concurrency: 1,
    });
    this.worker.on('failed', (job, error) => {
      this.logger.warn({ kind: job?.name, err: error }, 'Job de sincronización fallido');
    });
    this.logger.log(`Sincronización programada: ${Object.keys(SYNC_SCHEDULES).join(', ')}`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    for (const redis of this.connections) {
      if (redis.status === 'end') continue;
      try {
        await redis.quit();
      } catch (error) {
        this.logger.warn({ err: error }, 'No se pudo cerrar una conexión de BullMQ');
      }
    }
  }
}
