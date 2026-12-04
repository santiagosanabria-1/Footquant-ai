import { expect, test } from '@playwright/test';
import { e2eCredentials, expectNoA11yViolations, login } from './support';

test.describe('Autenticación', () => {
  test('sin sesión redirige a /login conservando el destino', async ({ page }) => {
    await page.goto('/sistema-diseno');
    await expect(page).toHaveURL(/\/login\?next=%2Fsistema-diseno$/);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
  });

  test('la página de login es accesible', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByLabel('Email')).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test('credenciales incorrectas muestran un error genérico y no crean sesión', async ({ page, context }) => {
    const { email } = e2eCredentials();
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Contraseña').fill('contraseña-incorrecta-e2e');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    // Next.js tiene su propio anunciador de rutas con role=alert: se busca dentro del formulario.
    await expect(page.locator('form').getByRole('alert')).toHaveText('Email o contraseña incorrectos');
    const cookies = await context.cookies();
    expect(cookies.some((c) => c.name.endsWith('fq_session'))).toBe(false);
  });

  test('validación en el cliente antes de enviar', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('no-es-un-email');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
    await expect(page.getByText('Email no válido')).toBeVisible();
    await expect(page.getByText('Introduce la contraseña')).toBeVisible();
  });

  test('login, panel con datos rotulados y logout', async ({ page, context }) => {
    await login(page);

    const session = (await context.cookies()).find((c) => c.name.endsWith('fq_session'));
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe('Lax');

    await expect(page.getByRole('heading', { name: 'Panel', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Próximos partidos' })).toBeVisible();
    // El seed solo contiene datos sintéticos: deben estar rotulados.
    await expect(page.getByRole('note')).toContainText('datos son de demostración');
    await expect(page.getByText('Sintético').first()).toBeVisible();
    await expectNoA11yViolations(page);

    await page.getByRole('button', { name: /Menú de usuario/ }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // La sesión revocada ya no da acceso aunque se vuelva atrás.
    await page.goto('/');
    await expect(page).toHaveURL(/\/login/);
  });

  test('tras iniciar sesión vuelve al destino solicitado', async ({ page }) => {
    await login(page, '/sistema-diseno');
    await expect(page.getByRole('heading', { name: 'Sistema de diseño', level: 1 })).toBeVisible();
  });
});
