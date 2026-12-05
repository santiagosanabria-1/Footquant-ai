import { describe, expect, it } from 'vitest';
import {
  assertValidCost,
  ceilingFor,
  createQuotaPolicy,
  InvalidQuotaPolicyError,
  quotaDay,
  remainingFor,
  type QuotaSnapshot,
} from './quota.js';

const snapshot = (used: number): QuotaSnapshot => ({
  provider: 'api-football',
  day: new Date('2026-12-04T00:00:00.000Z'),
  used,
  limit: 100,
  reserved: 15,
});

describe('política de cuota', () => {
  it('acepta el presupuesto Free (100/día, reserva 15)', () => {
    expect(createQuotaPolicy(100, 15)).toEqual({ dailyLimit: 100, safetyReserve: 15 });
  });

  it('rechaza límites o reservas inválidos', () => {
    for (const [limit, reserve] of [
      [0, 0],
      [100, 100],
      [100, -1],
      [10.5, 1],
      [100, 1.5],
    ] as const) {
      expect(() => createQuotaPolicy(limit, reserve)).toThrow(InvalidQuotaPolicyError);
    }
  });

  it('la prioridad normal no puede tocar la reserva; la alta sí', () => {
    expect(ceilingFor(100, 15, 'normal')).toBe(85);
    expect(ceilingFor(100, 15, 'high')).toBe(100);
    expect(remainingFor(snapshot(80), 'normal')).toBe(5);
    expect(remainingFor(snapshot(80), 'high')).toBe(20);
  });

  it('lo restante nunca es negativo (p. ej. tras reconciliar con el proveedor)', () => {
    expect(remainingFor(snapshot(120), 'high')).toBe(0);
    expect(remainingFor(snapshot(90), 'normal')).toBe(0);
  });

  it('el día de cuota es la medianoche UTC', () => {
    // 23:30 en Bogotá (UTC-5) ya es el día siguiente en UTC.
    expect(quotaDay(new Date('2026-12-05T04:30:00.000Z')).toISOString()).toBe(
      '2026-12-05T00:00:00.000Z',
    );
    expect(quotaDay(new Date('2026-12-04T23:59:59.999Z')).toISOString()).toBe(
      '2026-12-04T00:00:00.000Z',
    );
  });

  it('el coste debe ser un entero positivo', () => {
    expect(() => assertValidCost(1)).not.toThrow();
    for (const cost of [0, -1, 1.5, Number.NaN]) {
      expect(() => assertValidCost(cost)).toThrow(RangeError);
    }
  });
});
