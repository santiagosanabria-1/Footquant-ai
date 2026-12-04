/**
 * Catálogo de permisos y roles de sistema (RBAC, docs/SECURITY.md §2).
 * Fuente única: el seed sincroniza la base de datos con estas constantes.
 */
export const PERMISSIONS = {
  'football:read': 'Consultar datos deportivos',
  'favorites:manage': 'Gestionar equipos favoritos',
  'lab:read': 'Consultar el Model Lab',
  'lab:run': 'Ejecutar experimentos en el Model Lab',
  'admin:users:manage': 'Gestionar usuarios y roles',
  'admin:sync:run': 'Lanzar y pausar sincronizaciones',
  'admin:settings:manage': 'Modificar la configuración',
  'admin:audit:read': 'Consultar la auditoría',
  'admin:health:read': 'Consultar el estado de los servicios y el consumo de API',
} as const;

export type PermissionKey = keyof typeof PERMISSIONS;

export const PERMISSION_KEYS = Object.keys(PERMISSIONS) as PermissionKey[];

export const SYSTEM_ROLES = {
  owner: { name: 'Propietario', permissions: PERMISSION_KEYS },
  analyst: {
    name: 'Analista',
    permissions: ['football:read', 'favorites:manage', 'lab:read', 'lab:run'],
  },
  viewer: { name: 'Lector', permissions: ['football:read', 'favorites:manage', 'lab:read'] },
} as const satisfies Record<string, { name: string; permissions: readonly PermissionKey[] }>;

export type SystemRoleKey = keyof typeof SYSTEM_ROLES;

/** Deny by default: concede solo si el conjunto contiene TODOS los permisos requeridos. */
export function hasAllPermissions(
  granted: ReadonlySet<string>,
  required: readonly PermissionKey[],
): boolean {
  return required.length > 0 && required.every((permission) => granted.has(permission));
}
