import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthenticateSessionUseCase } from './application/authenticate-session.use-case.js';
import { CreateUserUseCase } from './application/create-user.use-case.js';
import { LoginUseCase } from './application/login.use-case.js';
import { LogoutUseCase } from './application/logout.use-case.js';
import { IDENTITY_REPOSITORY } from './application/ports/identity.repository.port.js';
import { LOGIN_RATE_LIMITER } from './application/ports/login-rate-limiter.port.js';
import { PASSWORD_HASHER } from './application/ports/password-hasher.port.js';
import { AccessGuard } from './infrastructure/http/access.guard.js';
import { AuthController } from './infrastructure/http/auth.controller.js';
import { CsrfGuard } from './infrastructure/http/csrf.guard.js';
import { PrismaIdentityRepository } from './infrastructure/persistence/prisma-identity.repository.js';
import { Argon2PasswordHasher } from './infrastructure/security/argon2-password-hasher.js';
import { RedisLoginRateLimiter } from './infrastructure/security/redis-login-rate-limiter.js';

@Module({
  controllers: [AuthController],
  providers: [
    { provide: IDENTITY_REPOSITORY, useClass: PrismaIdentityRepository },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: LOGIN_RATE_LIMITER, useClass: RedisLoginRateLimiter },
    LoginUseCase,
    LogoutUseCase,
    AuthenticateSessionUseCase,
    CreateUserUseCase,
    // Orden: primero CSRF (no depende de la sesión), después autorización deny-by-default.
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [CreateUserUseCase],
})
export class IdentityModule {}
