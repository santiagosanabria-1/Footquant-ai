import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakePasswordHasher,
  InMemoryIdentityRepository,
  ownerGrant,
} from '../../../../test/support/in-memory-identity.repository.js';
import { AuthenticateSessionUseCase } from './authenticate-session.use-case.js';
import { InvalidCredentialsError, TooManyLoginAttemptsError } from './errors.js';
import { LoginUseCase } from './login.use-case.js';
import { LogoutUseCase } from './logout.use-case.js';
import { hashSessionToken } from './session-token.js';

const now = new Date('2026-12-04T15:00:00.000Z');
const clock = { now: () => now };
const allowAll = { consume: async () => true };
const PASSWORD = 'marea-azul-sobre-el-estadio';

function command(password = PASSWORD, previousToken: string | null = null) {
  return { email: 'owner@example.com', password, ip: '203.0.113.7', userAgent: 'vitest', previousToken };
}

describe('LoginUseCase', () => {
  let repo: InMemoryIdentityRepository;
  let hasher: FakePasswordHasher;
  let login: LoginUseCase;

  beforeEach(() => {
    repo = new InMemoryIdentityRepository();
    hasher = new FakePasswordHasher();
    login = new LoginUseCase(repo, hasher, allowAll, clock);
    repo.addUser({ email: 'owner@example.com', passwordHash: `fake$${PASSWORD}` }, ownerGrant());
  });

  it('crea una sesión y guarda solo el hash del token', async () => {
    const result = await login.execute(command());
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.currentUser).toMatchObject({ role: { key: 'owner' }, organization: { name: 'Espacio personal' } });
    expect(repo.sessions).toHaveLength(1);
    expect(repo.sessions[0]?.tokenHash).toBe(hashSessionToken(result.token));
    expect(JSON.stringify(repo.sessions)).not.toContain(result.token);
    expect(result.expiresAt.toISOString()).toBe('2026-12-11T15:00:00.000Z');
    expect(repo.audit.at(-1)?.action).toBe('auth.login.succeeded');
  });

  it('rechaza una contraseña incorrecta con error genérico y cuenta el fallo', async () => {
    await expect(login.execute(command('incorrecta'))).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect([...repo.users.values()][0]?.failedLoginCount).toBe(1);
    expect(repo.audit.at(-1)).toMatchObject({ action: 'auth.login.failed', metadata: { reason: 'bad_password' } });
  });

  it('un usuario inexistente también verifica un hash (tiempo similar) y falla igual', async () => {
    await expect(
      login.execute({ ...command(), email: 'nadie@example.com' }),
    ).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(hasher.verifyCalls).toBe(1);
    expect(repo.audit.at(-1)).toMatchObject({ actorUserId: null, metadata: { reason: 'unknown_user' } });
  });

  it('bloquea tras 5 fallos y rechaza incluso la contraseña correcta mientras dura', async () => {
    for (let i = 0; i < 5; i++) {
      await expect(login.execute(command('incorrecta'))).rejects.toBeInstanceOf(InvalidCredentialsError);
    }
    const user = [...repo.users.values()][0]!;
    expect(user.lockedUntil?.getTime()).toBe(now.getTime() + 15 * 60_000);
    await expect(login.execute(command())).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(repo.audit.at(-1)).toMatchObject({ metadata: { reason: 'locked' } });
  });

  it('fallos concurrentes se cuentan todos y activan el bloqueo', async () => {
    const attempts = Array.from({ length: 5 }, () => login.execute(command('incorrecta')));
    const results = await Promise.allSettled(attempts);
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    const user = [...repo.users.values()][0]!;
    expect(user.failedLoginCount).toBe(5);
    expect(user.lockedUntil?.getTime()).toBe(now.getTime() + 15 * 60_000);
  });

  it('usuarios deshabilitados o sin membresía no inician sesión', async () => {
    repo.addUser({ email: 'off@example.com', passwordHash: `fake$${PASSWORD}`, status: 'disabled' }, ownerGrant());
    repo.addUser({ email: 'solo@example.com', passwordHash: `fake$${PASSWORD}` }, null);
    await expect(login.execute({ ...command(), email: 'off@example.com' })).rejects.toBeInstanceOf(InvalidCredentialsError);
    await expect(login.execute({ ...command(), email: 'solo@example.com' })).rejects.toBeInstanceOf(InvalidCredentialsError);
    expect(repo.sessions).toHaveLength(0);
  });

  it('el éxito reinicia el contador de fallos', async () => {
    await expect(login.execute(command('incorrecta'))).rejects.toThrow();
    await login.execute(command());
    expect([...repo.users.values()][0]?.failedLoginCount).toBe(0);
  });

  it('rota la sesión previa del mismo navegador', async () => {
    const first = await login.execute(command());
    await login.execute(command(PASSWORD, first.token));
    expect(repo.sessions[0]?.revokedAt).toEqual(now);
    expect(repo.sessions[1]?.revokedAt).toBeNull();
  });

  it('respeta el limitador por IP antes de consultar credenciales', async () => {
    const limited = new LoginUseCase(repo, hasher, { consume: async () => false }, clock);
    await expect(limited.execute(command())).rejects.toBeInstanceOf(TooManyLoginAttemptsError);
    expect(hasher.verifyCalls).toBe(0);
  });
});

describe('AuthenticateSessionUseCase y LogoutUseCase', () => {
  it('resuelve la sesión, deja de hacerlo tras el logout y registra la auditoría', async () => {
    const repo = new InMemoryIdentityRepository();
    repo.addUser({ email: 'owner@example.com', passwordHash: `fake$${PASSWORD}` }, ownerGrant());
    const { token } = await new LoginUseCase(repo, new FakePasswordHasher(), allowAll, clock).execute(command());
    const authenticate = new AuthenticateSessionUseCase(repo, clock);

    const principal = await authenticate.execute(token);
    expect(principal?.permissions.has('football:read')).toBe(true);

    await new LogoutUseCase(repo, clock).execute(token, '203.0.113.7');
    expect(await authenticate.execute(token)).toBeNull();
    expect(repo.audit.at(-1)?.action).toBe('auth.logout');
  });

  it('descarta tokens con formato inválido sin consultar la BD', async () => {
    const repo = new InMemoryIdentityRepository();
    const authenticate = new AuthenticateSessionUseCase(repo, clock);
    expect(await authenticate.execute("' OR 1=1 --")).toBeNull();
    expect(await authenticate.execute('a'.repeat(43))).toBeNull();
  });

  it('una sesión de un usuario deshabilitado deja de ser válida', async () => {
    const repo = new InMemoryIdentityRepository();
    const user = repo.addUser({ email: 'owner@example.com', passwordHash: `fake$${PASSWORD}` }, ownerGrant());
    const { token } = await new LoginUseCase(repo, new FakePasswordHasher(), allowAll, clock).execute(command());
    user.status = 'disabled';
    expect(await new AuthenticateSessionUseCase(repo, clock).execute(token)).toBeNull();
  });
});
