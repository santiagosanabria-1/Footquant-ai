import { Inject, Injectable } from '@nestjs/common';
import { emailSchema } from '@footquant/validation';
import { PASSWORD_VIOLATION_MESSAGES, validatePassword } from '../domain/password-policy.js';
import type { SystemRoleKey } from '../domain/permissions.js';
import { WeakPasswordError } from './errors.js';
import { IDENTITY_REPOSITORY, type IdentityRepository } from './ports/identity.repository.port.js';
import { PASSWORD_HASHER, type PasswordHasher } from './ports/password-hasher.port.js';

export interface CreateUserCommand {
  readonly email: string;
  readonly displayName: string;
  readonly password: string;
  readonly organizationSlug: string;
  readonly roleKey: SystemRoleKey;
  readonly updateExisting: boolean;
}

/** Alta de usuarios fuera de la web (registro abierto deshabilitado; docs/SECURITY.md §1). */
@Injectable()
export class CreateUserUseCase {
  constructor(
    @Inject(IDENTITY_REPOSITORY) private readonly repository: IdentityRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
  ) {}

  async execute(command: CreateUserCommand): Promise<{ userId: string; created: boolean }> {
    const email = emailSchema.parse(command.email);
    const displayName = command.displayName.trim();
    if (displayName.length === 0 || displayName.length > 120) {
      throw new Error('El nombre debe tener entre 1 y 120 caracteres');
    }
    const violations = validatePassword(command.password, email);
    if (violations.length > 0) {
      throw new WeakPasswordError(violations.map((v) => PASSWORD_VIOLATION_MESSAGES[v]));
    }

    const result = await this.repository.upsertUserWithRole({
      email,
      displayName,
      passwordHash: await this.hasher.hash(command.password),
      organizationSlug: command.organizationSlug,
      roleKey: command.roleKey,
      updateExisting: command.updateExisting,
    });
    await this.repository.appendAudit({
      action: result.created ? 'user.created' : 'user.credentials_reset',
      targetType: 'user',
      targetId: result.userId,
      metadata: { role: command.roleKey, via: 'cli' },
    });
    return result;
  }
}
