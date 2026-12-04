import type {
  AuditEntry,
  IdentityRepository,
  MembershipGrant,
  NewSession,
  SessionRecord,
  UpsertUserInput,
  UserCredentials,
} from '../../src/modules/identity/application/ports/identity.repository.port.js';
import type { PasswordHasher } from '../../src/modules/identity/application/ports/password-hasher.port.js';

type StoredUser = { -readonly [K in keyof UserCredentials]: UserCredentials[K] } & { lastLoginAt: Date | null };
interface StoredSession extends NewSession {
  id: string;
  lastSeenAt: Date;
  revokedAt: Date | null;
}

/** Repositorio en memoria para tests: mismo contrato que el adaptador Prisma. */
export class InMemoryIdentityRepository implements IdentityRepository {
  readonly users = new Map<string, StoredUser>();
  readonly sessions: StoredSession[] = [];
  readonly audit: AuditEntry[] = [];
  readonly grants = new Map<string, MembershipGrant>();
  private sequence = 0;

  addUser(user: Partial<StoredUser> & Pick<StoredUser, 'email' | 'passwordHash'>, grant: MembershipGrant | null): StoredUser {
    const stored: StoredUser = {
      id: `00000000-0000-7000-8000-${String(++this.sequence).padStart(12, '0')}`,
      displayName: 'Persona de prueba',
      status: 'active',
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
      ...user,
    };
    this.users.set(stored.id, stored);
    if (grant) this.grants.set(stored.id, grant);
    return stored;
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    // Copia, como una lectura real: los cambios posteriores no se reflejan en lo ya leído.
    const user = [...this.users.values()].find((u) => u.email === email);
    return user ? { ...user } : null;
  }

  async incrementFailedLogins(userId: string): Promise<number> {
    const user = this.users.get(userId)!;
    user.failedLoginCount += 1;
    return user.failedLoginCount;
  }

  async extendLock(userId: string, until: Date): Promise<void> {
    const user = this.users.get(userId)!;
    if (user.lockedUntil === null || user.lockedUntil < until) user.lockedUntil = until;
  }

  async recordSuccessfulLogin(userId: string, at: Date): Promise<void> {
    const user = this.users.get(userId)!;
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    user.lastLoginAt = at;
  }

  async findPrimaryMembership(userId: string): Promise<MembershipGrant | null> {
    return this.grants.get(userId) ?? null;
  }

  async createSession(session: NewSession): Promise<{ id: string }> {
    const id = `10000000-0000-7000-8000-${String(++this.sequence).padStart(12, '0')}`;
    this.sessions.push({ ...session, id, lastSeenAt: new Date(session.expiresAt.getTime() - 7 * 86_400_000), revokedAt: null });
    return { id };
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const session = this.sessions.find((s) => s.tokenHash === tokenHash);
    if (!session) return null;
    const user = this.users.get(session.userId)!;
    const grant = this.grants.get(user.id);
    return {
      id: session.id,
      expiresAt: session.expiresAt,
      lastSeenAt: session.lastSeenAt,
      revokedAt: session.revokedAt,
      user: { id: user.id, email: user.email, displayName: user.displayName, status: user.status },
      membership: grant && grant.organizationId === session.organizationId ? grant : null,
    };
  }

  async touchSession(sessionId: string, at: Date): Promise<void> {
    this.sessions.find((s) => s.id === sessionId)!.lastSeenAt = at;
  }

  async revokeSessionByTokenHash(tokenHash: string, at: Date) {
    const session = this.sessions.find((s) => s.tokenHash === tokenHash && s.revokedAt === null);
    if (!session) return null;
    session.revokedAt = at;
    return { id: session.id, userId: session.userId, organizationId: session.organizationId };
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    this.audit.push(entry);
  }

  async upsertUserWithRole(_input: UpsertUserInput): Promise<{ userId: string; created: boolean }> {
    throw new Error('No usado en estos tests');
  }
}

/** Hasher reversible y rápido SOLO para tests (argon2 real se prueba aparte). */
export class FakePasswordHasher implements PasswordHasher {
  verifyCalls = 0;
  async hash(password: string): Promise<string> {
    return `fake$${password}`;
  }
  async verify(hash: string, password: string): Promise<boolean> {
    this.verifyCalls++;
    return hash === `fake$${password}`;
  }
}

export const ORG_ID = '20000000-0000-7000-8000-000000000001';

export function ownerGrant(): MembershipGrant {
  return {
    organizationId: ORG_ID,
    organizationName: 'Espacio personal',
    roleKey: 'owner',
    roleName: 'Propietario',
    permissions: ['football:read', 'admin:users:manage'],
  };
}

export function viewerGrant(): MembershipGrant {
  return { ...ownerGrant(), roleKey: 'viewer', roleName: 'Lector', permissions: ['lab:read'] };
}
