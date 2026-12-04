import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '../../domain/permissions.js';
import type { Principal } from '../../application/principal.js';

export const ACCESS_POLICY = 'footquant:access-policy';

export type AccessPolicy =
  | { readonly kind: 'public' }
  | { readonly kind: 'authenticated' }
  | { readonly kind: 'permissions'; readonly permissions: readonly PermissionKey[] };

/** Ruta accesible sin sesión (health, login, csrf). */
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ACCESS_POLICY, { kind: 'public' } satisfies AccessPolicy);

/** Requiere sesión válida pero ningún permiso concreto (p. ej. /auth/me). */
export const Authenticated = (): MethodDecorator & ClassDecorator =>
  SetMetadata(ACCESS_POLICY, { kind: 'authenticated' } satisfies AccessPolicy);

/** Requiere sesión y TODOS los permisos indicados. */
export const RequirePermissions = (...permissions: [PermissionKey, ...PermissionKey[]]): MethodDecorator & ClassDecorator =>
  SetMetadata(ACCESS_POLICY, { kind: 'permissions', permissions } satisfies AccessPolicy);

export interface AuthenticatedRequest {
  principal?: Principal;
}

/** Identidad resuelta por AccessGuard. Solo usar en rutas no públicas. */
export const CurrentPrincipal = createParamDecorator((_: unknown, context: ExecutionContext): Principal => {
  const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
  if (!request.principal) {
    throw new Error('CurrentPrincipal usado en una ruta sin AccessGuard autenticado');
  }
  return request.principal;
});
