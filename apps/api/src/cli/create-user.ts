/**
 * Alta de usuarios por CLI (el registro abierto está deshabilitado; docs/SECURITY.md §1).
 *
 *   pnpm --filter @footquant/api user:create -- --email tu@correo.com --name "Tu nombre" [--role owner] [--update-existing]
 *
 * La contraseña se pide por teclado sin mostrarse. Para automatización (E2E) puede
 * leerse de la variable FOOTQUANT_NEW_USER_PASSWORD; nunca se acepta como argumento,
 * para que no quede en el historial de la shell.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { parseEnv } from '../config/env.js';
import { PrismaService } from '../infrastructure/prisma/prisma.service.js';
import { CreateUserUseCase } from '../modules/identity/application/create-user.use-case.js';
import { SYSTEM_ROLES, type SystemRoleKey } from '../modules/identity/domain/permissions.js';
import { PrismaIdentityRepository } from '../modules/identity/infrastructure/persistence/prisma-identity.repository.js';
import { Argon2PasswordHasher } from '../modules/identity/infrastructure/security/argon2-password-hasher.js';

const rootEnv = resolve(import.meta.dirname, '../../../../.env');
if (process.env['NODE_ENV'] !== 'production' && existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

function isRoleKey(value: string): value is SystemRoleKey {
  return Object.hasOwn(SYSTEM_ROLES, value);
}

async function readHiddenLine(prompt: string): Promise<string> {
  const { stdin, stdout } = process;
  if (!stdin.isTTY) throw new Error('Se necesita una terminal interactiva o FOOTQUANT_NEW_USER_PASSWORD');
  stdout.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  return new Promise((resolvePromise, reject) => {
    let value = '';
    const onData = (chunk: string): void => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          cleanup();
          stdout.write('\n');
          resolvePromise(value);
          return;
        }
        if (char === '\u0003') {
          cleanup();
          reject(new Error('Cancelado'));
          return;
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1);
        else value += char;
      }
    };
    const cleanup = (): void => {
      stdin.off('data', onData);
      stdin.setRawMode(false);
      stdin.pause();
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  // pnpm reenvía el separador `--` al script; se descarta para no tratar el resto como posicional.
  const argv = process.argv.slice(2);
  const { values } = parseArgs({
    args: argv[0] === '--' ? argv.slice(1) : argv,
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      role: { type: 'string', default: 'owner' },
      organization: { type: 'string', default: 'personal' },
      'update-existing': { type: 'boolean', default: false },
    },
    strict: true,
  });
  if (!values.email || !values.name) {
    throw new Error('Uso: user:create -- --email <email> --name <nombre> [--role owner|analyst|viewer] [--update-existing]');
  }
  if (!isRoleKey(values.role)) throw new Error(`Rol desconocido: ${values.role}`);

  let password = process.env['FOOTQUANT_NEW_USER_PASSWORD'];
  if (!password) {
    password = await readHiddenLine('Contraseña (mín. 12 caracteres): ');
    const repeated = await readHiddenLine('Repite la contraseña: ');
    if (password !== repeated) throw new Error('Las contraseñas no coinciden');
  }

  // Composición manual (sin contenedor de Nest): tsx no emite metadatos de decoradores.
  const prisma = new PrismaService(parseEnv(process.env));
  try {
    const useCase = new CreateUserUseCase(new PrismaIdentityRepository(prisma), new Argon2PasswordHasher());
    const result = await useCase.execute({
      email: values.email,
      displayName: values.name,
      password,
      organizationSlug: values.organization,
      roleKey: values.role,
      updateExisting: values['update-existing'],
    });
    console.log(result.created ? 'Usuario creado.' : 'Usuario actualizado; sus sesiones abiertas se cerraron.');
  } finally {
    await prisma.$disconnect();
  }
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'inesperado';
  if (error.message) return error.message;
  // Errores de red (p. ej. AggregateError de una conexión rechazada) traen el código, no el mensaje.
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? `${error.name} ${code} (¿está la base de datos en marcha? pnpm infra:up)` : error.name;
}

try {
  await main();
} catch (error) {
  // Los mensajes de los errores de dominio son seguros de mostrar (nunca incluyen la contraseña).
  console.error(`Error: ${describeError(error)}`);
  process.exitCode = 1;
}
