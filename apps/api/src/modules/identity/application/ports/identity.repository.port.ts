import type { SystemRoleKey } from '../../domain/permissions.js';

export const IDENTITY_REPOSITORY = Symbol('IDENTITY_REPOSITORY');

export interface UserCredentials {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly passwordHash: string | null;
  readonly status: 'active' | 'invited' | 'disabled';
  readonly failedLoginCount: number;
  readonly lockedUntil: Date | null;
}

export interface MembershipGrant {
  readonly organizationId: string;
  readonly organizationName: string;
  readonly roleKey: string;
  readonly roleName: string;
  readonly permissions: readonly string[];
}

/** Sesión con todo lo necesario para autorizar una petición. */
export interface SessionRecord {
  readonly id: string;
  readonly expiresAt: Date;
  readonly lastSeenAt: Date;
  readonly revokedAt: Date | null;
  readonly user: {
    readonly id: string;
    readonly email: string;
    readonly displayName: string;
    readonly status: 'active' | 'invited' | 'disabled';
  };
  /** null si el usuario ya no pertenece a la organización de la sesión. */
  readonly membership: MembershipGrant | null;
}

export interface NewSession {
  readonly userId: string;
  readonly organizationId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly ip: string | null;
  readonly userAgent: string | null;
}

export interface AuditEntry {
  readonly action: string;
  readonly organizationId?: string | null;
  readonly actorUserId?: string | null;
  readonly targetType?: string;
  readonly targetId?: string;
  readonly ip?: string | null;
  readonly metadata?: Record<string, string | number | boolean | null>;
}

export interface UpsertUserInput {
  readonly email: string;
  readonly displayName: string;
  readonly passwordHash: string;
  readonly organizationSlug: string;
  readonly roleKey: SystemRoleKey;
  /** Si es false y el email ya existe, falla con UserAlreadyExistsError. */
  readonly updateExisting: boolean;
}

export class UserAlreadyExistsError extends Error {
  constructor() {
    super('Ya existe un usuario con ese email');
    this.name = 'UserAlreadyExistsError';
  }
}

export interface IdentityRepository {
  findCredentialsByEmail(email: string): Promise<UserCredentials | null>;
  /** Suma un fallo de forma atómica (sin leer-modificar-escribir) y devuelve el total resultante. */
  incrementFailedLogins(userId: string): Promise<number>;
  /** Fija el bloqueo solo si amplía el vigente: peticiones concurrentes nunca lo acortan. */
  extendLock(userId: string, until: Date): Promise<void>;
  recordSuccessfulLogin(userId: string, at: Date): Promise<void>;
  /** Membresía principal (la más antigua) del usuario, con sus permisos. */
  findPrimaryMembership(userId: string): Promise<MembershipGrant | null>;
  createSession(session: NewSession): Promise<{ readonly id: string }>;
  findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  touchSession(sessionId: string, at: Date): Promise<void>;
  revokeSessionByTokenHash(tokenHash: string, at: Date): Promise<{ readonly id: string; readonly userId: string; readonly organizationId: string } | null>;
  appendAudit(entry: AuditEntry): Promise<void>;
  upsertUserWithRole(input: UpsertUserInput): Promise<{ readonly userId: string; readonly created: boolean }>;
}
