import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ReadinessReport } from '@footquant/types';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { summarizeReadiness, type ProbeResult } from '../domain/readiness.js';
import { HEALTH_PROBES, type HealthProbe } from './ports/health-probe.port.js';

export const PROBE_TIMEOUT_MS = 2_000;

@Injectable()
export class CheckReadinessUseCase {
  private readonly logger = new Logger(CheckReadinessUseCase.name);

  constructor(
    @Inject(HEALTH_PROBES) private readonly probes: readonly HealthProbe[],
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<ReadinessReport> {
    const results = await Promise.all(this.probes.map((probe) => this.run(probe)));
    return summarizeReadiness(results, this.clock.now());
  }

  private async run(probe: HealthProbe): Promise<ProbeResult> {
    const started = performance.now();
    try {
      await probe.check(AbortSignal.timeout(PROBE_TIMEOUT_MS));
      return { name: probe.name, health: { status: 'up', latencyMs: elapsed(started) } };
    } catch (error) {
      // El detalle va al log del servidor; la respuesta HTTP solo lleva un mensaje genérico.
      this.logger.warn({ probe: probe.name, err: error }, 'Health check fallido');
      const timedOut = error instanceof DOMException && error.name === 'TimeoutError';
      return {
        name: probe.name,
        health: {
          status: 'down',
          latencyMs: elapsed(started),
          message: timedOut ? 'Tiempo de espera agotado' : 'No disponible',
        },
      };
    }
  }
}

function elapsed(started: number): number {
  return Math.round(performance.now() - started);
}
