import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Env } from '../src/config/env.js';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service.js';
import { hashRequestParams } from '../src/modules/ingestion/application/request-key.js';
import { QuotaExhaustedError } from '../src/modules/ingestion/domain/errors.js';
import { createQuotaPolicy } from '../src/modules/ingestion/domain/quota.js';
import { PrismaApiRequestLog } from '../src/modules/ingestion/infrastructure/persistence/prisma-api-request-log.js';
import { PrismaQuotaLedger } from '../src/modules/ingestion/infrastructure/persistence/prisma-quota-ledger.js';

/**
 * Integración con PostgreSQL real (CI define DATABASE_URL y aplica las migraciones).
 * Cada ejecución usa un proveedor ficticio único y lo borra al terminar.
 */
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Ledger de cuota en PostgreSQL (e2e)', () => {
  const provider = `test-${randomUUID().slice(0, 8)}`;
  const now = new Date('2026-12-04T15:00:00.000Z');
  let prisma: PrismaService;

  const ledger = (dailyLimit: number, safetyReserve: number, at = now) =>
    new PrismaQuotaLedger(
      prisma,
      { now: () => at },
      {
        provider,
        policy: createQuotaPolicy(dailyLimit, safetyReserve),
      },
    );

  beforeAll(() => {
    prisma = new PrismaService({ DATABASE_URL: databaseUrl } as Env);
  });

  afterAll(async () => {
    await prisma.quotaUsageDaily.deleteMany({ where: { provider } });
    await prisma.apiRequestLog.deleteMany({ where: { provider } });
    await prisma.$disconnect();
  });

  it('reservas concurrentes nunca superan el techo de la prioridad normal', async () => {
    const l = ledger(20, 5);
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () => l.reserve(1, 'normal')),
    );
    const ok = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(ok).toHaveLength(15);
    expect(rejected).toHaveLength(15);
    for (const r of rejected) expect(r.reason).toBeInstanceOf(QuotaExhaustedError);
    expect(await l.snapshot()).toMatchObject({ used: 15, limit: 20, reserved: 5 });
  });

  it('la prioridad alta consume la reserva hasta el límite, nunca más', async () => {
    const l = ledger(20, 5);
    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => l.reserve(1, 'high')),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    await expect(l.reserve(1, 'high')).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect((await l.snapshot()).used).toBe(20);
  });

  it('un día nuevo (UTC) empieza en cero', async () => {
    const tomorrow = ledger(20, 5, new Date('2026-12-05T00:00:01.000Z'));
    expect(await tomorrow.reserve(2, 'normal')).toMatchObject({ used: 2, limit: 20 });
  });

  it('reconciliar solo corrige hacia arriba y adopta el límite del proveedor', async () => {
    const day = new Date('2026-12-06T12:00:00.000Z');
    const l = ledger(100, 15, day);
    await l.reserve(10, 'normal');
    expect(await l.reconcile({ used: 4, limit: 100 })).toMatchObject({ used: 10, limit: 100 });
    expect(await l.reconcile({ used: 40, limit: 7500 })).toMatchObject({
      used: 40,
      limit: 7500,
      reserved: 15,
    });
  });

  it('un coste mayor que el techo se rechaza sin crear la fila', async () => {
    const day = new Date('2026-12-07T12:00:00.000Z');
    const l = ledger(20, 5, day);
    await expect(l.reserve(16, 'normal')).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect((await l.snapshot()).used).toBe(0);
  });

  it('registra peticiones en api_request_log sin parámetros en claro', async () => {
    const log = new PrismaApiRequestLog(prisma);
    const paramsHash = hashRequestParams({ league: 39, season: 2026 });
    const entry = {
      provider,
      endpoint: '/fixtures',
      paramsHash,
      statusCode: 200,
      durationMs: 123.6,
      fromCache: false,
      quotaCost: 1,
      errorCode: null,
      requestedAt: now,
    };
    await log.record(entry);
    const rows = await prisma.apiRequestLog.findMany({ where: { provider } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      endpoint: '/fixtures',
      paramsHash,
      durationMs: 124,
      quotaCost: 1,
    });
    await expect(log.record({ ...entry, paramsHash: 'x' })).rejects.toThrow(RangeError);
  });
});
