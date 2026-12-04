import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../../../../config/env.js';
import type { HealthProbe } from '../../application/ports/health-probe.port.js';

@Injectable()
export class AnalyticsEngineProbe implements HealthProbe {
  readonly name = 'analyticsEngine';

  constructor(@Inject(ENV) private readonly env: Env) {}

  async check(signal: AbortSignal): Promise<void> {
    const response = await fetch(new URL('/health', this.env.ANALYTICS_ENGINE_URL), {
      signal,
      headers: { authorization: `Bearer ${this.env.ANALYTICS_ENGINE_TOKEN}` },
    });
    if (!response.ok) {
      throw new Error(`analytics-engine respondió ${response.status}`);
    }
  }
}
