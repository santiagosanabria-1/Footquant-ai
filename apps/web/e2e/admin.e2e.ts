import { expect, test } from '@playwright/test';
import { expectNoA11yViolations, login } from './support';

test.describe('Administración', () => {
  test('el panel de consumo de la API muestra la cuota y es accesible', async ({ page }) => {
    await login(page, '/administracion');
    await expect(page.getByRole('heading', { name: 'Administración', level: 1 })).toBeVisible();
    await expect(page.getByRole('meter', { name: 'Solicitudes usadas hoy' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sincronizaciones recientes' })).toBeVisible();
    await expectNoA11yViolations(page);
  });
});
