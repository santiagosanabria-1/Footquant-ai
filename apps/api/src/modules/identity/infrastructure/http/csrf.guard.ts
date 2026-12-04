import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ENV, type Env } from '../../../../config/env.js';
import { authCookieNames, readCookie } from './auth-cookies.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'x-csrf-token';

/**
 * CSRF (docs/SECURITY.md §3): en métodos no seguros exige que `Origin` sea el de la web
 * y que la cabecera `x-csrf-token` coincida con la cookie CSRF (doble envío).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigin: string;
  private readonly csrfCookie: string;

  constructor(@Inject(ENV) env: Env) {
    this.allowedOrigin = new URL(env.WEB_ORIGIN).origin;
    this.csrfCookie = authCookieNames(env.NODE_ENV === 'production').csrf;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;

    if (request.headers.origin !== this.allowedOrigin) {
      throw new ForbiddenException('Origen no permitido');
    }
    const header = request.headers[CSRF_HEADER];
    const cookie = readCookie(request.cookies, this.csrfCookie);
    if (typeof header !== 'string' || !cookie || !safeEqual(header, cookie)) {
      throw new ForbiddenException('Token CSRF inválido o ausente');
    }
    return true;
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
