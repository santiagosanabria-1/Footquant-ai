import { describe, expect, it } from 'vitest';
import { validatePassword } from './password-policy.js';
import { hasAllPermissions, SYSTEM_ROLES } from './permissions.js';
import {
  isLocked,
  isSessionActive,
  lockUntilAfterFailure,
  SESSION_IDLE_TIMEOUT_MS,
  sessionExpiry,
  shouldTouchSession,
} from './session-policy.js';

const now = new Date('2026-12-04T15:00:00.000Z');
const minutes = (n: number) => n * 60_000;

describe('permisos', () => {
  it('niega por defecto si no se exige ningún permiso', () => {
    expect(hasAllPermissions(new Set(['football:read']), [])).toBe(false);
  });

  it('exige todos los permisos requeridos', () => {
    const granted = new Set<string>(SYSTEM_ROLES.viewer.permissions);
    expect(hasAllPermissions(granted, ['football:read'])).toBe(true);
    expect(hasAllPermissions(granted, ['football:read', 'admin:users:manage'])).toBe(false);
  });

  it('el owner tiene todos los permisos y el viewer ninguno de administración', () => {
    expect(SYSTEM_ROLES.owner.permissions).toContain('admin:users:manage');
    expect(SYSTEM_ROLES.viewer.permissions.some((p) => p.startsWith('admin:'))).toBe(false);
  });
});

describe('sesiones', () => {
  const active = { expiresAt: sessionExpiry(now), lastSeenAt: now, revokedAt: null };

  it('una sesión recién creada está activa y caduca a los 7 días', () => {
    expect(isSessionActive(active, now)).toBe(true);
    expect(sessionExpiry(now).toISOString()).toBe('2026-12-11T15:00:00.000Z');
  });

  it('caduca por inactividad, por fecha absoluta y por revocación', () => {
    const later = new Date(now.getTime() + SESSION_IDLE_TIMEOUT_MS);
    expect(isSessionActive(active, later)).toBe(false);
    expect(isSessionActive({ ...active, expiresAt: now }, now)).toBe(false);
    expect(isSessionActive({ ...active, revokedAt: now }, now)).toBe(false);
  });

  it('solo actualiza last_seen_at cada 5 minutos', () => {
    expect(shouldTouchSession(now, new Date(now.getTime() + minutes(4)))).toBe(false);
    expect(shouldTouchSession(now, new Date(now.getTime() + minutes(5)))).toBe(true);
  });
});

describe('bloqueo progresivo', () => {
  it('no bloquea antes del 5.º fallo', () => {
    expect(lockUntilAfterFailure(4, now)).toBeNull();
  });

  it('bloquea 15 min en el 5.º fallo y duplica después, con tope de 24 h', () => {
    expect(lockUntilAfterFailure(5, now)?.getTime()).toBe(now.getTime() + minutes(15));
    expect(lockUntilAfterFailure(6, now)?.getTime()).toBe(now.getTime() + minutes(30));
    expect(lockUntilAfterFailure(50, now)?.getTime()).toBe(now.getTime() + minutes(24 * 60));
  });

  it('isLocked respeta la fecha', () => {
    expect(isLocked(null, now)).toBe(false);
    expect(isLocked(new Date(now.getTime() + 1), now)).toBe(true);
    expect(isLocked(now, now)).toBe(false);
  });
});

describe('política de contraseñas', () => {
  it('acepta una contraseña larga y no común', () => {
    expect(validatePassword('marea-azul-sobre-el-estadio', 'owner@example.com')).toEqual([]);
  });

  it('detecta longitud, comunes y email contenido', () => {
    expect(validatePassword('corta', 'a@b.co')).toContain('too_short');
    expect(validatePassword('x'.repeat(129), 'a@b.co')).toContain('too_long');
    expect(validatePassword('Password1234', 'a@b.co')).toContain('common');
    expect(validatePassword('sebastian-2026-xyz', 'sebastian@example.com')).toContain('contains_email');
  });

  it('cuenta caracteres Unicode, no bytes', () => {
    expect(validatePassword('ñandú-ñandú', 'a@b.co')).toContain('too_short');
  });
});
