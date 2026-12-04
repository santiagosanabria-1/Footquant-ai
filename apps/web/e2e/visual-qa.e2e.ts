import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from '@playwright/test';
import { login } from './support';

/**
 * Capturas para la revisión visual manual (desktop/tablet/mobile).
 * Solo se ejecuta con QA_SCREENSHOTS_DIR definido; no forma parte de CI.
 */
const outDir = process.env['QA_SCREENSHOTS_DIR'];
const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 812 },
] as const;

test.describe('Capturas de QA visual', () => {
  test.skip(!outDir, 'Define QA_SCREENSHOTS_DIR para generar capturas');

  for (const viewport of VIEWPORTS) {
    test(`login y panel en ${viewport.name}`, async ({ page }) => {
      const dir = resolve(outDir!);
      mkdirSync(dir, { recursive: true });
      await page.setViewportSize(viewport);
      await page.goto('/login');
      await page.screenshot({ path: `${dir}/${viewport.name}-login.png`, fullPage: true });
      await login(page);
      await page.getByRole('heading', { name: 'Próximos partidos' }).waitFor();
      await page.screenshot({ path: `${dir}/${viewport.name}-panel.png`, fullPage: true });
      if (viewport.name === 'mobile') {
        await page.getByRole('button', { name: 'Mostrar u ocultar la navegación' }).click();
        await page.getByRole('dialog').waitFor();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${dir}/${viewport.name}-menu.png` });
      } else {
        await page.getByRole('button', { name: 'Mostrar u ocultar la navegación' }).first().click();
        // Espera a que termine la transición de ancho del sidebar (200 ms).
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${dir}/${viewport.name}-panel-colapsado.png` });
      }
    });
  }
});
