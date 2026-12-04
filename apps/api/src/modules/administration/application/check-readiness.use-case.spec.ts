import { describe, expect, it } from 'vitest';
import { CheckReadinessUseCase } from './check-readiness.use-case.js';
import type { HealthProbe } from './ports/health-probe.port.js';

const fixedNow = { now: () => new Date('2026-12-04T15:00:00.000Z') };

const probe = (name: string, check: HealthProbe['check']): HealthProbe => ({ name, check });

describe('CheckReadinessUseCase', () => {
  it('informa ok cuando todas las dependencias responden', async () => {
    const useCase = new CheckReadinessUseCase(
      [probe('database', async () => {}), probe('redis', async () => {})],
      fixedNow,
    );
    const report = await useCase.execute();
    expect(report.status).toBe('ok');
    expect(report.checkedAt).toBe('2026-12-04T15:00:00.000Z');
    expect(report.components['database']?.status).toBe('up');
  });

  it('degrada el estado y no filtra detalles internos cuando una dependencia falla', async () => {
    const useCase = new CheckReadinessUseCase(
      [
        probe('database', async () => {}),
        probe('redis', async () => {
          throw new Error('ECONNREFUSED 10.0.0.5:6379 password=secreto');
        }),
      ],
      fixedNow,
    );
    const report = await useCase.execute();
    expect(report.status).toBe('degraded');
    expect(report.components['redis']).toMatchObject({ status: 'down', message: 'No disponible' });
    expect(JSON.stringify(report)).not.toContain('secreto');
  });

  it('marca como caída una dependencia que no responde a tiempo', async () => {
    const hanging = probe(
      'analyticsEngine',
      (signal) =>
        new Promise((_, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason));
        }),
    );
    const report = await new CheckReadinessUseCase([hanging], fixedNow).execute();
    expect(report.components['analyticsEngine']).toMatchObject({
      status: 'down',
      message: 'Tiempo de espera agotado',
    });
  }, 5_000);

  it('sin dependencias registradas no se declara listo', async () => {
    const report = await new CheckReadinessUseCase([], fixedNow).execute();
    expect(report.status).toBe('degraded');
  });
});
