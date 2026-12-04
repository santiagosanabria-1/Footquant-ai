import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Credenciales del usuario E2E (E2E_USER_EMAIL / E2E_USER_PASSWORD) desde el .env raíz en local.
const rootEnv = resolve(import.meta.dirname, '../../.env');
if (!process.env['CI'] && existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const isCI = Boolean(process.env['CI']);
const baseURL = process.env['E2E_BASE_URL'] ?? 'http://localhost:3100';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: 1,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // En local se usa Microsoft Edge instalado (sin descargar navegadores); en CI, Chromium de Playwright.
      use: { ...devices['Desktop Chrome'], ...(isCI ? {} : { channel: 'msedge' }) },
    },
  ],
  // En local se reutilizan los servidores ya arrancados; en CI se levantan los compilados.
  webServer: [
    {
      command: 'pnpm --filter @footquant/api start',
      url: 'http://localhost:4000/health/live',
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @footquant/web start',
      url: `${baseURL}/login`,
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
