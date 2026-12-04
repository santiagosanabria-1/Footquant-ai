import { Inject, Injectable } from '@nestjs/common';
import type { CurrentUser } from '@footquant/validation';
import { CLOCK, type Clock } from '../../../common/time/clock.js';
import { isLocked, lockUntilAfterFailure, sessionExpiry } from '../domain/session-policy.js';
import { InvalidCredentialsError, TooManyLoginAttemptsError } from './errors.js';
import {
  IDENTITY_REPOSITORY,
  type IdentityRepository,
  type MembershipGrant,
  type UserCredentials,
} from './ports/identity.repository.port.js';
import { LOGIN_RATE_LIMITER, type LoginRateLimiter } from './ports/login-rate-limiter.port.js';
import { PASSWORD_HASHER, type PasswordHasher } from './ports/password-hasher.port.js';
import { generateSessionToken, hashSessionToken, looksLikeSessionToken } from './session-token.js';

export interface LoginCommand {
  readonly email: string;
  readonly password: string;
  readonly ip: string | null;
  readonly userAgent: string | null;
  /** Token de una sesión previa en el mismo navegador: se revoca (rotación). */
  readonly previousToken: string | null;
}

export interface LoginResult {
  readonly token: string;
  readonly expiresAt: Date;
  readonly currentUser: CurrentUser;
}

type FailureReason = 'unknown_user' | 'locked' | 'inactive' | 'bad_password' | 'no_membership';

@Injectable()
export class LoginUseCase {
  /** Hash de referencia para igualar el tiempo de respuesta cuando el usuario no existe. */
  private dummyHash: Promise<string> | undefined;

  constructor(
    @Inject(IDENTITY_REPOSITORY) private readonly repository: IdentityRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(LOGIN_RATE_LIMITER) private readonly limiter: LoginRateLimiter,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: LoginCommand): Promise<LoginResult> {
    if (!(await this.limiter.consume(`ip:${command.ip ?? 'unknown'}`))) {
      await this.audit('auth.login.rate_limited', command.ip, null, null);
      throw new TooManyLoginAttemptsError();
    }

    const now = this.clock.now();
    const credentials = await this.repository.findCredentialsByEmail(command.email);
    const membership = await this.authenticate(credentials, command.password, now);

    if (!membership.ok) {
      await this.audit('auth.login.failed', command.ip, credentials?.id ?? null, null, membership.reason);
      throw new InvalidCredentialsError();
    }

    const user = membership.user;
    await this.repository.recordSuccessfulLogin(user.id, now);
    if (command.previousToken && looksLikeSessionToken(command.previousToken)) {
      await this.repository.revokeSessionByTokenHash(hashSessionToken(command.previousToken), now);
    }

    const { token, tokenHash } = generateSessionToken();
    const expiresAt = sessionExpiry(now);
    const session = await this.repository.createSession({
      userId: user.id,
      organizationId: membership.grant.organizationId,
      tokenHash,
      expiresAt,
      ip: command.ip,
      userAgent: command.userAgent?.slice(0, 512) ?? null,
    });
    await this.audit('auth.login.succeeded', command.ip, user.id, membership.grant.organizationId, undefined, session.id);

    return {
      token,
      expiresAt,
      currentUser: {
        user: { id: user.id, email: user.email, displayName: user.displayName },
        organization: { id: membership.grant.organizationId, name: membership.grant.organizationName },
        role: { key: membership.grant.roleKey, name: membership.grant.roleName },
        permissions: [...membership.grant.permissions].sort(),
      },
    };
  }

  private async authenticate(
    credentials: UserCredentials | null,
    password: string,
    now: Date,
  ): Promise<
    | { ok: true; user: UserCredentials; grant: MembershipGrant }
    | { ok: false; reason: FailureReason }
  > {
    if (!credentials) {
      await this.hasher.verify(await this.getDummyHash(), password);
      return { ok: false, reason: 'unknown_user' };
    }
    if (isLocked(credentials.lockedUntil, now)) {
      await this.hasher.verify(await this.getDummyHash(), password);
      return { ok: false, reason: 'locked' };
    }
    if (credentials.status !== 'active' || credentials.passwordHash === null) {
      await this.hasher.verify(await this.getDummyHash(), password);
      return { ok: false, reason: 'inactive' };
    }
    if (!(await this.hasher.verify(credentials.passwordHash, password))) {
      // El contador se incrementa en la BD: fallos concurrentes no se pierden.
      const failed = await this.repository.incrementFailedLogins(credentials.id);
      const lockUntil = lockUntilAfterFailure(failed, now);
      if (lockUntil) await this.repository.extendLock(credentials.id, lockUntil);
      return { ok: false, reason: 'bad_password' };
    }
    const grant = await this.repository.findPrimaryMembership(credentials.id);
    if (!grant) {
      return { ok: false, reason: 'no_membership' };
    }
    return { ok: true, user: credentials, grant };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('footquant-dummy-password-for-timing');
    return this.dummyHash;
  }

  private audit(
    action: string,
    ip: string | null,
    actorUserId: string | null,
    organizationId: string | null,
    reason?: FailureReason,
    sessionId?: string,
  ): Promise<void> {
    return this.repository.appendAudit({
      action,
      ip,
      actorUserId,
      organizationId,
      ...(sessionId ? { targetType: 'session', targetId: sessionId } : {}),
      ...(reason ? { metadata: { reason } } : {}),
    });
  }
}
