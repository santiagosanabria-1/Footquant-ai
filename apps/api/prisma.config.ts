import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'prisma/config';

// Prisma 7 no carga .env automáticamente. En local se usa el .env de la raíz del monorepo;
// en CI las variables llegan por el entorno.
const rootEnv = resolve(import.meta.dirname, '../../.env');
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Las migraciones usan el rol migrador (DDL); la app en runtime usa DATABASE_URL.
    url: process.env['MIGRATION_DATABASE_URL'] ?? '',
  },
});
