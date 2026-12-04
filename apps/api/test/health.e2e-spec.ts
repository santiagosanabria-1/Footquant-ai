import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ProblemDetailsFilter } from '../src/common/http/problem-details.filter.js';
import { CLOCK } from '../src/common/time/clock.js';
import { CheckReadinessUseCase } from '../src/modules/administration/application/check-readiness.use-case.js';
import {
  HEALTH_PROBES,
  type HealthProbe,
} from '../src/modules/administration/application/ports/health-probe.port.js';
import { HealthController } from '../src/modules/administration/infrastructure/http/health.controller.js';

/** Monta el controlador real con sondas sintéticas: no requiere PostgreSQL ni Redis. */
async function createApp(probes: HealthProbe[]): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [
      CheckReadinessUseCase,
      { provide: HEALTH_PROBES, useValue: probes },
      { provide: CLOCK, useValue: { now: () => new Date('2026-12-04T15:00:00.000Z') } },
    ],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  app.useGlobalFilters(new ProblemDetailsFilter());
  await app.init();
  return app;
}

describe('Health (e2e)', () => {
  describe('con todas las dependencias disponibles', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await createApp([{ name: 'database', check: async () => {} }]);
    });
    afterAll(async () => app.close());

    it('GET /health/live → 200', async () => {
      await request(app.getHttpServer()).get('/health/live').expect(200, { status: 'ok' });
    });

    it('GET /health/ready → 200 con el informe', async () => {
      const res = await request(app.getHttpServer()).get('/health/ready').expect(200);
      expect(res.body).toMatchObject({
        status: 'ok',
        checkedAt: '2026-12-04T15:00:00.000Z',
        components: { database: { status: 'up' } },
      });
    });

    it('rutas inexistentes responden problem+json', async () => {
      const res = await request(app.getHttpServer()).get('/no-existe').expect(404);
      expect(res.headers['content-type']).toContain('application/problem+json');
      expect(res.body).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    });
  });

  describe('con una dependencia caída', () => {
    let app: INestApplication;
    beforeAll(async () => {
      app = await createApp([
        {
          name: 'redis',
          check: async () => {
            throw new Error('ECONNREFUSED');
          },
        },
      ]);
    });
    afterAll(async () => app.close());

    it('GET /health/ready → 503 degradado', async () => {
      const res = await request(app.getHttpServer()).get('/health/ready').expect(503);
      expect(res.body).toMatchObject({ status: 'degraded', components: { redis: { status: 'down' } } });
    });
  });
});
