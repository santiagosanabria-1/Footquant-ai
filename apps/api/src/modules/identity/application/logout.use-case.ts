import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { IDENTITY_REPOSITORY, type IdentityRepository } from './ports/identity.repository.port.js';
import { hashSessionToken, looksLikeSessionToken } from './session-token.js';

/** Revoca la sesión del token. Idempotente: un token desconocido no es un error. */
@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(IDENTITY_REPOSITORY) private readonly repository: IdentityRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(token: string | null, ip: string | null): Promise<void> {
    if (!token || !looksLikeSessionToken(token)) return;
    const revoked = await this.repository.revokeSessionByTokenHash(hashSessionToken(token), this.clock.now());
    if (revoked) {
      await this.repository.appendAudit({
        action: 'auth.logout',
        actorUserId: revoked.userId,
        organizationId: revoked.organizationId,
        targetType: 'session',
        targetId: revoked.id,
        ip,
      });
    }
  }
}
