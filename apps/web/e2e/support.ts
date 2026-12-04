import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export function e2eCredentials(): { email: string; password: string } {
  const email = process.env['E2E_USER_EMAIL'];
  const password = process.env['E2E_USER_PASSWORD'];
  if (!email || !password) {
    throw new Error('Faltan E2E_USER_EMAIL / E2E_USER_PASSWORD (ver .env.example y README).');
  }
  return { email, password };
}

export async function login(page: Page, next = '/'): Promise<void> {
  const { email, password } = e2eCredentials();
  await page.goto(next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(next);
}

/** Auditoría automática WCAG 2.1 A/AA con axe. */
export async function expectNoA11yViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    results.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(' ')) })),
  ).toEqual([]);
}
