import { describe, expect, it } from 'vitest';
import { bogotaCalendarDate, formatDateTime, formatTime } from './format';

describe('formato en America/Bogota (ADR-0007)', () => {
  it('un partido a las 03:00 UTC pertenece al día anterior en Bogotá', () => {
    expect(bogotaCalendarDate('2026-12-05T03:00:00Z')).toBe('2026-12-04');
    expect(bogotaCalendarDate('2026-12-05T05:00:00Z')).toBe('2026-12-05');
  });

  it('convierte la hora UTC a UTC-5', () => {
    expect(formatTime('2026-12-04T20:00:00Z')).toMatch(/^03:00:00\s?p\.\s?m\.$/);
  });

  it('devuelve null ante fechas inválidas en lugar de inventar un valor', () => {
    expect(formatDateTime('no-es-fecha')).toBeNull();
    expect(bogotaCalendarDate('')).toBeNull();
  });
});
