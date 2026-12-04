import { describe, expect, it } from 'vitest';
import { calendarDateSchema, dataKindSchema, paginationQuerySchema, timeZoneSchema } from './common.js';

describe('calendarDateSchema', () => {
  it('acepta fechas reales', () => {
    expect(calendarDateSchema.parse('2026-12-04')).toBe('2026-12-04');
  });

  it('rechaza fechas imposibles y formatos ambiguos', () => {
    expect(calendarDateSchema.safeParse('2026-02-30').success).toBe(false);
    expect(calendarDateSchema.safeParse('04/12/2026').success).toBe(false);
  });
});

describe('timeZoneSchema', () => {
  it('acepta America/Bogota y rechaza zonas inexistentes', () => {
    expect(timeZoneSchema.safeParse('America/Bogota').success).toBe(true);
    expect(timeZoneSchema.safeParse('Mars/Olympus').success).toBe(false);
  });
});

describe('dataKindSchema', () => {
  it('solo admite los cuatro tipos de dato del ADR-0008', () => {
    expect(dataKindSchema.options).toEqual(['observed', 'estimate', 'simulation', 'synthetic']);
    expect(dataKindSchema.safeParse('guess').success).toBe(false);
  });
});

describe('paginationQuerySchema', () => {
  it('aplica límite por defecto y convierte strings de query', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 25 });
    expect(paginationQuerySchema.parse({ limit: '10' })).toEqual({ limit: 10 });
  });

  it('acota el límite máximo', () => {
    expect(paginationQuerySchema.safeParse({ limit: '1000' }).success).toBe(false);
  });
});
