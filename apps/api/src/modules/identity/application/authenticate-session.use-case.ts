import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { isSessionActive, shouldTouchSession } from '../domain/session-policy.js';
import { IDENTITY_REPOSITORY, type IdentityRepository } from './ports/identity.repository.port.js';
import type { Principal } from './principal.js';
import { hashSessionToken, looksLikeSessionToken } from './session-token.js';

/** Resuelve el token de la cookie a una identidad, o null si no es válido. */
@Injectable()
export class AuthenticateSessionUseCase {
  constructor(
    @Inject(IDENTITY_REPOSITORY) private readonly repository: IdentityRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(token: string): Promise<Principal | null> {
    if (!looksLikeSessionToken(token)) return null;

    const session = await this.repository.findSessionByTokenHash(hashSessionToken(token));
    const now = this.clock.now();
    if (
      !session ||
      !isSessionActive(session, now) ||
      session.user.status !== 'active' ||
      session.membership === null
    ) {
      return null;
    }

    if (shouldTouchSession(session.lastSeenAt, now)) {
      await this.repository.touchSession(session.id, now);
    }

    const { membership, user } = session;
    return {
      sessionId: session.id,
      userId: user.id,
      email: user.email,
      displayName: user.displayName,
      organizationId: membership.organizationId,
      organizationName: membership.organizationName,
      role: { key: membership.roleKey, name: membership.roleName },
      permissions: new Set(membership.permissions),
    };
  }
}
