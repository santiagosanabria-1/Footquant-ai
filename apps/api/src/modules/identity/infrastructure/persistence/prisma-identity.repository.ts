import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import {
  type AuditEntry,
  type IdentityRepository,
  type MembershipGrant,
  type NewSession,
  type SessionRecord,
  type UpsertUserInput,
  type UserCredentials,
  UserAlreadyExistsError,
} from '../../application/ports/identity.repository.port.js';

const membershipInclude = {
  organization: { select: { name: true, deletedAt: true } },
  role: { select: { key: true, name: true, permissions: { select: { permission: { select: { key: true } } } } } },
} satisfies Prisma.MembershipInclude;

type MembershipWithGrant = Prisma.MembershipGetPayload<{ include: typeof membershipInclude }>;

function toGrant(membership: MembershipWithGrant | null): MembershipGrant | null {
  if (!membership || membership.organization.deletedAt !== null) return null;
  return {
    organizationId: membership.organizationId,
    organizationName: membership.organization.name,
    roleKey: membership.role.key,
    roleName: membership.role.name,
    permissions: membership.role.permissions.map((rp) => rp.permission.key),
  };
}

@Injectable()
export class PrismaIdentityRepository implements IdentityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    return this.prisma.user.findFirst({
      where: { email, deletedAt: null },
      select: {
        id: true,
        email: true,
        displayName: true,
        passwordHash: true,
        status: true,
        failedLoginCount: true,
        lockedUntil: true,
      },
    });
  }

  async incrementFailedLogins(userId: string): Promise<number> {
    // UPDATE ... SET failed_login_count = failed_login_count + 1 RETURNING: atómico en PostgreSQL.
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: { increment: 1 } },
      select: { failedLoginCount: true },
    });
    return user.failedLoginCount;
  }

  async extendLock(userId: string, until: Date): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId, OR: [{ lockedUntil: null }, { lockedUntil: { lt: until } }] },
      data: { lockedUntil: until },
    });
  }

  async recordSuccessfulLogin(userId: string, at: Date): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: at },
    });
  }

  async findPrimaryMembership(userId: string): Promise<MembershipGrant | null> {
    const membership = await this.prisma.membership.findFirst({
      where: { userId, organization: { deletedAt: null } },
      orderBy: { createdAt: 'asc' },
      include: membershipInclude,
    });
    return toGrant(membership);
  }

  async createSession(session: NewSession): Promise<{ id: string }> {
    return this.prisma.session.create({ data: session, select: { id: true } });
  }

  async findSessionByTokenHash(tokenHash: string): Promise<SessionRecord | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, email: true, displayName: true, status: true, deletedAt: true } },
      },
    });
    if (!session || session.user.deletedAt !== null) return null;

    const membership = await this.prisma.membership.findUnique({
      where: { organizationId_userId: { organizationId: session.organizationId, userId: session.userId } },
      include: membershipInclude,
    });
    return {
      id: session.id,
      expiresAt: session.expiresAt,
      lastSeenAt: session.lastSeenAt,
      revokedAt: session.revokedAt,
      user: {
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        status: session.user.status,
      },
      membership: toGrant(membership),
    };
  }

  async touchSession(sessionId: string, at: Date): Promise<void> {
    await this.prisma.session.update({ where: { id: sessionId }, data: { lastSeenAt: at } });
  }

  async revokeSessionByTokenHash(
    tokenHash: string,
    at: Date,
  ): Promise<{ id: string; userId: string; organizationId: string } | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, organizationId: true, revokedAt: true },
    });
    if (!session || session.revokedAt !== null) return null;
    await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: at } });
    return { id: session.id, userId: session.userId, organizationId: session.organizationId };
  }

  async appendAudit(entry: AuditEntry): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        action: entry.action,
        organizationId: entry.organizationId ?? null,
        actorUserId: entry.actorUserId ?? null,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        ip: entry.ip ?? null,
        ...(entry.metadata ? { metadata: entry.metadata } : {}),
      },
    });
  }

  async upsertUserWithRole(input: UpsertUserInput): Promise<{ userId: string; created: boolean }> {
    return this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.findUniqueOrThrow({
        where: { slug: input.organizationSlug },
        select: { id: true },
      });
      const role = await tx.role.findFirstOrThrow({
        where: { organizationId: null, key: input.roleKey },
        select: { id: true },
      });

      const existing = await tx.user.findUnique({ where: { email: input.email }, select: { id: true } });
      if (existing && !input.updateExisting) throw new UserAlreadyExistsError();

      const credentials = {
        displayName: input.displayName,
        passwordHash: input.passwordHash,
        status: 'active' as const,
        failedLoginCount: 0,
        lockedUntil: null,
        deletedAt: null,
      };
      const user = existing
        ? await tx.user.update({ where: { id: existing.id }, data: credentials, select: { id: true } })
        : await tx.user.create({ data: { email: input.email, ...credentials }, select: { id: true } });

      if (existing) {
        // Cambio de credenciales: se cierran todas las sesiones abiertas.
        await tx.session.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.membership.upsert({
        where: { organizationId_userId: { organizationId: organization.id, userId: user.id } },
        update: { roleId: role.id },
        create: { organizationId: organization.id, userId: user.id, roleId: role.id },
      });

      return { userId: user.id, created: !existing };
    });
  }
}
