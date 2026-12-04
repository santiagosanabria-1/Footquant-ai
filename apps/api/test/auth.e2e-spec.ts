import { Controller, Get, Post } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../src/app.setup.js';
import { ProblemDetailsFilter } from '../src/common/http/problem-details.filter.js';
import { CLOCK } from '../src/common/time/clock.js';
import { ENV, type Env } from '../src/config/env.js';
import { GetDashboardOverviewUseCase } from '../src/modules/football/application/get-dashboard-overview.use-case.js';
import { FIXTURE_READ_REPOSITORY } from '../src/modules/football/application/ports/fixture-read.repository.port.js';
import { DashboardController } from '../src/modules/football/infrastructure/http/dashboard.controller.js';
import { AuthenticateSessionUseCase } from '../src/modules/identity/application/authenticate-session.use-case.js';
import { LoginUseCase } from '../src/modules/identity/application/login.use-case.js';
import { LogoutUseCase } from '../src/modules/identity/application/logout.use-case.js';
import { IDENTITY_REPOSITORY } from '../src/modules/identity/application/ports/identity.repository.port.js';
import { LOGIN_RATE_LIMITER } from '../src/modules/identity/application/ports/login-rate-limiter.port.js';
import { PASSWORD_HASHER } from '../src/modules/identity/application/ports/password-hasher.port.js';
import { Public } from '../src/modules/identity/infrastructure/http/access.decorators.js';
import { AccessGuard } from '../src/modules/identity/infrastructure/http/access.guard.js';
import { AuthController } from '../src/modules/identity/infrastructure/http/auth.controller.js';
import { CsrfGuard } from '../src/modules/identity/infrastructure/http/csrf.guard.js';
import {
  FakePasswordHasher,
  InMemoryIdentityRepository,
  ownerGrant,
  viewerGrant,
} from './support/in-memory-identity.repository.js';

const ORIGIN = 'http://localhost:3100';

/** `set-cookie` siempre como lista (supertest lo tipa como string). */
function setCookies(res: { headers: Record<string, unknown> }): string[] {
  const value = res.headers['set-cookie'];
  return Array.isArray(value) ? value.map(String) : typeof value === 'string' ? [value] : [];
}
const PASSWORD = 'marea-azul-sobre-el-estadio';

/** Controlador sin política de acceso: debe quedar denegado por defecto. */
@Controller('sin-politica')
class UndeclaredController {
  @Get()
  get(): string {
    return 'no debería verse';
  }
}

@Controller('publico')
class PublicMutationController {
  @Post()
  @Public()
  post(): { ok: true } {
    return { ok: true };
  }
}

const env = {
  NODE_ENV: 'test',
  WEB_ORIGIN: ORIGIN,
  TRUST_PROXY: 'loopback',
} as Env;

describe('Auth (e2e)', () => {
  let app: NestExpressApplication;
  let repo: InMemoryIdentityRepository;

  beforeAll(async () => {
    repo = new InMemoryIdentityRepository();
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController, DashboardController, UndeclaredController, PublicMutationController],
      providers: [
        { provide: ENV, useValue: env },
        { provide: CLOCK, useValue: { now: () => new Date() } },
        { provide: IDENTITY_REPOSITORY, useValue: repo },
        { provide: PASSWORD_HASHER, useClass: FakePasswordHasher },
        { provide: LOGIN_RATE_LIMITER, useValue: { consume: async () => true } },
        {
          provide: FIXTURE_READ_REPOSITORY,
          useValue: {
            listByKickoffWindow: async () => [],
            countCatalog: async () => ({ competitions: 0, teams: 0, fixtures: 0 }),
          },
        },
        LoginUseCase,
        LogoutUseCase,
        AuthenticateSessionUseCase,
        GetDashboardOverviewUseCase,
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
      ],
    }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
    configureApp(app, env);
    await app.init();
  });

  afterAll(async () => app.close());

  beforeEach(() => {
    repo.users.clear();
    repo.grants.clear();
    repo.sessions.length = 0;
    repo.addUser({ email: 'owner@example.com', passwordHash: `fake$${PASSWORD}` }, ownerGrant());
    repo.addUser({ email: 'viewer@example.com', passwordHash: `fake$${PASSWORD}` }, viewerGrant());
  });

  /** Agente con cookie CSRF obtenida como lo haría el navegador. */
  async function csrfAgent() {
    const agent = request.agent(app.getHttpServer());
    const res = await agent.get('/v1/auth/csrf').expect(200);
    const csrfToken = (res.body as { csrfToken: string }).csrfToken;
    return { agent, csrfToken };
  }

  async function loggedIn(email = 'owner@example.com') {
    const { agent, csrfToken } = await csrfAgent();
    const res = await agent
      .post('/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('x-csrf-token', csrfToken)
      .send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return { agent, csrfToken, res };
  }

  it('GET /v1/auth/csrf emite una cookie legible y SameSite=Strict, y la reutiliza', async () => {
    const { agent, csrfToken } = await csrfAgent();
    expect(csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const again = await agent.get('/v1/auth/csrf').expect(200);
    expect(again.body).toEqual({ csrfToken });
    const cookie = setCookies(again)[0] ?? '';
    expect(cookie).toContain('fq_csrf=');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).not.toContain('HttpOnly');
  });

  it('login correcto: cookie de sesión HttpOnly + SameSite=Lax y usuario sin datos sensibles', async () => {
    const { res } = await loggedIn();
    const cookie = setCookies(res).find((c) => c.startsWith('fq_session=')) ?? '';
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).toMatchObject({ user: { email: 'owner@example.com' }, role: { key: 'owner' } });
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|token/i);
  });

  it('login incorrecto: 401 problem+json con mensaje genérico', async () => {
    const { agent, csrfToken } = await csrfAgent();
    const res = await agent
      .post('/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('x-csrf-token', csrfToken)
      .send({ email: 'owner@example.com', password: 'incorrecta' })
      .expect(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body).toMatchObject({ code: 'UNAUTHENTICATED', detail: 'Email o contraseña incorrectos' });
    expect(setCookies(res).some((c) => c.startsWith('fq_session='))).toBe(false);
  });

  it('cuerpo inválido: 400 con errores por campo', async () => {
    const { agent, csrfToken } = await csrfAgent();
    const res = await agent
      .post('/v1/auth/login')
      .set('Origin', ORIGIN)
      .set('x-csrf-token', csrfToken)
      .send({ email: 'no-es-email' })
      .expect(400);
    expect(res.body.code).toBe('BAD_REQUEST');
    expect(res.body.errors.map((e: { path: string }) => e.path)).toEqual(expect.arrayContaining(['email', 'password']));
  });

  describe('CSRF', () => {
    it('rechaza mutaciones sin token, con token distinto o desde otro origen', async () => {
      const { agent, csrfToken } = await csrfAgent();
      const body = { email: 'owner@example.com', password: PASSWORD };
      await agent.post('/v1/auth/login').set('Origin', ORIGIN).send(body).expect(403);
      await agent.post('/v1/auth/login').set('Origin', ORIGIN).set('x-csrf-token', 'x'.repeat(43)).send(body).expect(403);
      await agent
        .post('/v1/auth/login')
        .set('Origin', 'https://evil.example')
        .set('x-csrf-token', csrfToken)
        .send(body)
        .expect(403);
      await agent.post('/v1/auth/login').set('x-csrf-token', csrfToken).send(body).expect(403);
    });

    it('también protege rutas públicas que mutan', async () => {
      await request(app.getHttpServer()).post('/v1/publico').set('Origin', ORIGIN).expect(403);
    });
  });

  describe('autorización', () => {
    it('/auth/me exige sesión y devuelve el usuario', async () => {
      await request(app.getHttpServer()).get('/v1/auth/me').expect(401);
      const { agent } = await loggedIn();
      const me = await agent.get('/v1/auth/me').expect(200);
      expect(me.body.permissions).toContain('football:read');
    });

    it('una cookie de sesión inventada no autentica', async () => {
      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Cookie', `fq_session=${'a'.repeat(43)}`)
        .expect(401);
    });

    it('el dashboard exige football:read (owner sí, viewer sin ese permiso no)', async () => {
      const owner = await loggedIn('owner@example.com');
      const overview = await owner.agent.get('/v1/dashboard/overview').expect(200);
      expect(overview.body).toMatchObject({ windowDays: 7, upcoming: [], containsSynthetic: false });

      const viewer = await loggedIn('viewer@example.com');
      const denied = await viewer.agent.get('/v1/dashboard/overview').expect(403);
      expect(denied.body.code).toBe('FORBIDDEN');
    });

    it('deny by default: una ruta sin política declarada responde 403 aun con sesión', async () => {
      const { agent } = await loggedIn();
      await agent.get('/v1/sin-politica').expect(403);
    });
  });

  it('logout revoca la sesión, borra la cookie y es idempotente', async () => {
    const { agent, csrfToken } = await loggedIn();
    const res = await agent.post('/v1/auth/logout').set('Origin', ORIGIN).set('x-csrf-token', csrfToken).expect(204);
    expect(setCookies(res).some((c) => c.startsWith('fq_session=;'))).toBe(true);
    await agent.get('/v1/auth/me').expect(401);
    expect(repo.sessions[0]?.revokedAt).not.toBeNull();
    await agent.post('/v1/auth/logout').set('Origin', ORIGIN).set('x-csrf-token', csrfToken).expect(204);
  });
});
