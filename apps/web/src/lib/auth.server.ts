import 'server-only';
import { redirect } from 'next/navigation';
import { type CurrentUser, currentUserSchema } from '@footquant/validation';
import { apiGet } from './api.server';

/**
 * Usuario de la sesión actual (Data Access Layer). La autorización real la hace
 * la API en cada petición; aquí solo se redirige si la sesión no es válida.
 * Lee cookies: debe llamarse dentro de un <Suspense> (cacheComponents).
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const result = await apiGet('/auth/me', currentUserSchema);
  if (result.ok) return result.data;
  if (result.reason === 'unauthenticated') redirect('/login');
  throw new Error(`No se pudo obtener la sesión (${result.reason})`);
}
