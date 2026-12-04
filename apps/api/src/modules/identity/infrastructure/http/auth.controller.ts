import { randomBytes } from 'node:crypto';
import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, loginRequestSchema, type LoginRequest } from '@footquant/validation';
import type { Request, Response } from 'express';
import { ZodValidationPipe } from '../../../../common/http/zod-validation.pipe.js';
import { ENV, type Env } from '../../../../config/env.js';
import { InvalidCredentialsError, TooManyLoginAttemptsError } from '../../application/errors.js';
import { LoginUseCase } from '../../application/login.use-case.js';
import { LogoutUseCase } from '../../application/logout.use-case.js';
import { type Principal, toCurrentUser } from '../../application/principal.js';
import { Authenticated, CurrentPrincipal, Public } from './access.decorators.js';
import {
  authCookieNames,
  clearSessionCookie,
  readCookie,
  setCsrfCookie,
  setSessionCookie,
} from './auth-cookies.js';

const CSRF_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly secure: boolean;

  constructor(
    private readonly login: LoginUseCase,
    private readonly logout: LogoutUseCase,
    @Inject(ENV) env: Env,
  ) {
    this.secure = env.NODE_ENV === 'production';
  }

  @Get('csrf')
  @Public()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Emite (o reutiliza) el token CSRF de doble envío.' })
  csrf(@Req() req: Request, @Res({ passthrough: true }) res: Response): { csrfToken: string } {
    const existing = readCookie(req.cookies, authCookieNames(this.secure).csrf);
    // Se reutiliza para no invalidar el token de otras pestañas abiertas.
    const csrfToken = existing && CSRF_TOKEN_PATTERN.test(existing) ? existing : randomBytes(32).toString('base64url');
    setCsrfCookie(res, this.secure, csrfToken);
    return { csrfToken };
  }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Inicia sesión y emite la cookie de sesión HttpOnly.' })
  async signIn(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<CurrentUser> {
    try {
      const result = await this.login.execute({
        email: body.email,
        password: body.password,
        ip: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
        previousToken: readCookie(req.cookies, authCookieNames(this.secure).session),
      });
      setSessionCookie(res, this.secure, result.token, result.expiresAt);
      return result.currentUser;
    } catch (error) {
      if (error instanceof InvalidCredentialsError) throw new UnauthorizedException(error.message);
      if (error instanceof TooManyLoginAttemptsError) {
        throw new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS);
      }
      throw error;
    }
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoca la sesión actual (idempotente) y borra la cookie.' })
  async signOut(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.logout.execute(readCookie(req.cookies, authCookieNames(this.secure).session), req.ip ?? null);
    clearSessionCookie(res, this.secure);
  }

  @Get('me')
  @Authenticated()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Usuario, organización, rol y permisos de la sesión actual.' })
  me(@CurrentPrincipal() principal: Principal): CurrentUser {
    return toCurrentUser(principal);
  }
}
