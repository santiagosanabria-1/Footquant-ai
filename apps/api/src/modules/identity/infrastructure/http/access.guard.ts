import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ENV, type Env } from '../../../../config/env.js';
import { AuthenticateSessionUseCase } from '../../application/authenticate-session.use-case.js';
import { hasAllPermissions } from '../../domain/permissions.js';
import { ACCESS_POLICY, type AccessPolicy, type AuthenticatedRequest } from './access.decorators.js';
import { authCookieNames, readCookie } from './auth-cookies.js';

/**
 * Autorización deny-by-default (docs/SECURITY.md §2): toda ruta debe declarar su
 * política con @Public, @Authenticated o @RequirePermissions; si no la declara, 403.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name);
  private readonly sessionCookie: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly authenticate: AuthenticateSessionUseCase,
    @Inject(ENV) env: Env,
  ) {
    this.sessionCookie = authCookieNames(env.NODE_ENV === 'production').session;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const policy = this.reflector.getAllAndOverride<AccessPolicy | undefined>(ACCESS_POLICY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!policy) {
      this.logger.error(
        { handler: `${context.getClass().name}.${context.getHandler().name}` },
        'Ruta sin política de acceso declarada: se deniega',
      );
      throw new ForbiddenException();
    }
    if (policy.kind === 'public') return true;

    const request = context.switchToHttp().getRequest<Request & AuthenticatedRequest>();
    const token = readCookie(request.cookies, this.sessionCookie);
    const principal = token ? await this.authenticate.execute(token) : null;
    if (!principal) {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }
    request.principal = principal;

    if (policy.kind === 'permissions' && !hasAllPermissions(principal.permissions, policy.permissions)) {
      throw new ForbiddenException('No tienes permiso para esta acción');
    }
    return true;
  }
}
