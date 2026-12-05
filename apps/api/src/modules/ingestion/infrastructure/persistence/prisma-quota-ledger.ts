import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../../common/time/clock.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { QuotaLedger } from '../../application/ports/quota-ledger.port.js';
import { QuotaExhaustedError } from '../../domain/errors.js';
import {
  assertValidCost,
  ceilingFor,
  quotaDay,
  type QuotaPolicy,
  type QuotaPriority,
  type QuotaSnapshot,
} from '../../domain/quota.js';

export const QUOTA_LEDGER_CONFIG = Symbol('QUOTA_LEDGER_CONFIG');

export interface QuotaLedgerConfig {
  readonly provider: string;
  readonly policy: QuotaPolicy;
}

interface QuotaRow {
  used: number;
  limit: number;
  reserved: number;
}

/** `YYYY-MM-DD` del día de cuota: se pasa como texto para no depender de la zona de la sesión. */
function isoDate(day: Date): string {
  return day.toISOString().slice(0, 10);
}

/**
 * Ledger en `quota_usage_daily`. Cada reserva es una sola sentencia
 * `INSERT … ON CONFLICT DO UPDATE … WHERE`, atómica frente a workers concurrentes:
 * si la fila no admite el coste, PostgreSQL no la actualiza y no devuelve filas.
 */
@Injectable()
export class PrismaQuotaLedger implements QuotaLedger {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(QUOTA_LEDGER_CONFIG) private readonly config: QuotaLedgerConfig,
  ) {}

  async reserve(cost: number, priority: QuotaPriority): Promise<QuotaSnapshot> {
    assertValidCost(cost);
    const day = quotaDay(this.clock.now());
    const { provider, policy } = this.config;
    const isHigh = priority === 'high';

    // Una fila nueva nace con los valores de la política: se comprueba aquí su techo.
    const firstRowCeiling = ceilingFor(policy.dailyLimit, policy.safetyReserve, priority);
    const rows =
      cost > firstRowCeiling
        ? []
        : await this.prisma.$queryRaw<QuotaRow[]>`
            INSERT INTO "quota_usage_daily" ("provider", "usage_date", "used", "limit", "reserved", "updated_at")
            VALUES (${provider}, ${isoDate(day)}::date, ${cost}, ${policy.dailyLimit}, ${policy.safetyReserve}, now())
            ON CONFLICT ("provider", "usage_date") DO UPDATE
              SET "used" = "quota_usage_daily"."used" + EXCLUDED."used", "updated_at" = now()
              WHERE "quota_usage_daily"."used" + EXCLUDED."used" <=
                CASE WHEN ${isHigh} THEN "quota_usage_daily"."limit"
                     ELSE "quota_usage_daily"."limit" - "quota_usage_daily"."reserved" END
            RETURNING "used", "limit", "reserved"`;

    const row = rows[0];
    if (!row) {
      throw new QuotaExhaustedError(priority, await this.snapshot());
    }
    return this.toSnapshot(day, row);
  }

  async reconcile(observed: { used: number; limit: number }): Promise<QuotaSnapshot> {
    if (!Number.isInteger(observed.used) || observed.used < 0) {
      throw new RangeError('El uso informado por el proveedor debe ser un entero ≥ 0');
    }
    if (!Number.isInteger(observed.limit) || observed.limit < 1) {
      throw new RangeError('El límite informado por el proveedor debe ser un entero positivo');
    }
    const day = quotaDay(this.clock.now());
    const { provider, policy } = this.config;
    const reserved = Math.min(policy.safetyReserve, observed.limit - 1);
    const rows = await this.prisma.$queryRaw<QuotaRow[]>`
      INSERT INTO "quota_usage_daily" ("provider", "usage_date", "used", "limit", "reserved", "updated_at")
      VALUES (${provider}, ${isoDate(day)}::date, ${observed.used}, ${observed.limit}, ${reserved}, now())
      ON CONFLICT ("provider", "usage_date") DO UPDATE
        SET "used" = GREATEST("quota_usage_daily"."used", EXCLUDED."used"),
            "limit" = EXCLUDED."limit",
            "reserved" = LEAST("quota_usage_daily"."reserved", EXCLUDED."limit" - 1),
            "updated_at" = now()
      RETURNING "used", "limit", "reserved"`;
    const row = rows[0];
    if (!row) {
      throw new Error('La reconciliación de cuota no devolvió la fila');
    }
    return this.toSnapshot(day, row);
  }

  async snapshot(): Promise<QuotaSnapshot> {
    const day = quotaDay(this.clock.now());
    const { provider, policy } = this.config;
    const row = await this.prisma.quotaUsageDaily.findUnique({
      where: { provider_usageDate: { provider, usageDate: day } },
      select: { used: true, limit: true, reserved: true },
    });
    return this.toSnapshot(
      day,
      row ?? { used: 0, limit: policy.dailyLimit, reserved: policy.safetyReserve },
    );
  }

  private toSnapshot(day: Date, row: QuotaRow): QuotaSnapshot {
    return {
      provider: this.config.provider,
      day,
      used: Number(row.used),
      limit: Number(row.limit),
      reserved: Number(row.reserved),
    };
  }
}
