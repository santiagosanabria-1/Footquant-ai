/**
 * Sincronización manual con API-Football (Fase 3).
 *
 *   pnpm --filter @footquant/api sync -- track --league <id> [--organization personal]
 *   pnpm --filter @footquant/api sync -- run <quota-reconcile|competitions|season-fixtures|day-fixtures|fixture-details|standings>
 *
 * `track` da de alta una competición a seguir (1 solicitud). `run` ejecuta una sincronización
 * una vez, con la misma cuota, registro y resiliencia que los jobs programados. Nunca arranca
 * el planificador: el CLI fuerza SYNC_ENABLED=false.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module.js';
import { parseEnv } from '../config/env.js';
import { SyncUseCase } from '../modules/ingestion/application/sync.use-case.js';
import { isSyncKind, SYNC_KINDS } from '../modules/ingestion/domain/sync.js';

const rootEnv = resolve(import.meta.dirname, '../../../../.env');
if (process.env['NODE_ENV'] !== 'production' && existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const USAGE = `Uso:
  sync -- track --league <id> [--organization personal]
  sync -- run <${SYNC_KINDS.join('|')}>`;

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const { values, positionals } = parseArgs({
    args: argv[0] === '--' ? argv.slice(1) : argv,
    options: {
      league: { type: 'string' },
      organization: { type: 'string', default: 'personal' },
    },
    allowPositionals: true,
    strict: true,
  });
  const [command, kind] = positionals;

  const env = parseEnv({
    ...process.env,
    SYNC_ENABLED: 'false',
    LOG_LEVEL: process.env['LOG_LEVEL'] ?? 'warn',
  });
  if (!env.API_FOOTBALL_KEY) {
    throw new Error('Falta API_FOOTBALL_KEY en .env (nunca se pasa por argumento)');
  }
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(env), {
    logger: ['error', 'warn'],
  });
  try {
    const sync = app.get(SyncUseCase);
    if (command === 'track' && values.league) {
      const tracked = await sync.trackCompetition(values.league, values.organization);
      console.log(`Competición seguida: ${tracked.name} (${tracked.competitionId})`);
    } else if (command === 'run' && kind && isSyncKind(kind)) {
      const result = await sync.run(kind);
      console.log(JSON.stringify({ kind, ...result }, null, 2));
      if (result.status === 'failed') process.exitCode = 1;
    } else {
      throw new Error(USAGE);
    }
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
