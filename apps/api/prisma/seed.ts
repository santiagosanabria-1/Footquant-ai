/**
 * Seed de FootQuant AI.
 *
 * 1. Datos de referencia reales del sistema: organización personal, permisos y roles.
 * 2. Datos deportivos SINTÉTICOS de demostración: provider = 'synthetic' e is_synthetic = true
 *    en todas las filas, y nombres que los delatan. No representan equipos ni partidos reales.
 *
 * Es idempotente: se puede ejecutar varias veces sin duplicar filas.
 * Se ejecuta con el rol migrador (MIGRATION_DATABASE_URL), vía `pnpm db:seed`.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const rootEnv = resolve(import.meta.dirname, '../../../.env');
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const url = process.env['MIGRATION_DATABASE_URL'];
if (!url) {
  throw new Error('MIGRATION_DATABASE_URL no está definida');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });

const SYNTHETIC = 'synthetic';

export const PERMISSIONS: ReadonlyArray<readonly [key: string, description: string]> = [
  ['football:read', 'Consultar datos deportivos'],
  ['favorites:manage', 'Gestionar equipos favoritos'],
  ['lab:read', 'Consultar el Model Lab'],
  ['lab:run', 'Ejecutar experimentos en el Model Lab'],
  ['admin:users:manage', 'Gestionar usuarios y roles'],
  ['admin:sync:run', 'Lanzar y pausar sincronizaciones'],
  ['admin:settings:manage', 'Modificar la configuración'],
  ['admin:audit:read', 'Consultar la auditoría'],
  ['admin:health:read', 'Consultar el estado de los servicios y el consumo de API'],
];

export const SYSTEM_ROLES: Record<string, { name: string; permissions: readonly string[] }> = {
  owner: { name: 'Propietario', permissions: PERMISSIONS.map(([key]) => key) },
  analyst: {
    name: 'Analista',
    permissions: ['football:read', 'favorites:manage', 'lab:read', 'lab:run'],
  },
  viewer: { name: 'Lector', permissions: ['football:read', 'favorites:manage', 'lab:read'] },
};

async function seedReferenceData(): Promise<void> {
  await prisma.organization.upsert({
    where: { slug: 'personal' },
    update: {},
    create: { name: 'Espacio personal', slug: 'personal', plan: 'personal' },
  });

  for (const [key, description] of PERMISSIONS) {
    await prisma.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }

  for (const [key, def] of Object.entries(SYSTEM_ROLES)) {
    // Roles de sistema: organization_id NULL (unicidad por índice parcial role_system_key_key).
    const existing = await prisma.role.findFirst({ where: { organizationId: null, key } });
    const role = existing
      ? await prisma.role.update({ where: { id: existing.id }, data: { name: def.name } })
      : await prisma.role.create({ data: { key, name: def.name } });

    const permissions = await prisma.permission.findMany({ where: { key: { in: [...def.permissions] } } });
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId: role.id, permissionId: p.id })),
      }),
    ]);
  }
}

async function seedSyntheticFootball(): Promise<void> {
  const fetchedAt = new Date();
  const base = { provider: SYNTHETIC, isSynthetic: true, fetchedAt } as const;

  const country = await prisma.country.upsert({
    where: { provider_externalId: { provider: SYNTHETIC, externalId: 'syn-country-1' } },
    update: {},
    create: { ...base, externalId: 'syn-country-1', name: 'País Sintético' },
  });

  const competition = await prisma.competition.upsert({
    where: { provider_externalId: { provider: SYNTHETIC, externalId: 'syn-league-1' } },
    update: {},
    create: {
      ...base,
      externalId: 'syn-league-1',
      name: 'Liga Sintética de Demostración',
      type: 'league',
      countryId: country.id,
    },
  });

  const season = await prisma.season.upsert({
    where: { competitionId_year: { competitionId: competition.id, year: 2026 } },
    update: {},
    create: {
      competitionId: competition.id,
      year: 2026,
      isCurrent: true,
      isSynthetic: true,
      fetchedAt,
    },
  });

  const teamNames = ['Atlético Demo', 'Deportivo Ficticio', 'Real Ejemplo', 'Unión Muestra'];
  const teams = [];
  for (const [index, name] of teamNames.entries()) {
    const externalId = `syn-team-${index + 1}`;
    teams.push(
      await prisma.team.upsert({
        where: { provider_externalId: { provider: SYNTHETIC, externalId } },
        update: {},
        create: { ...base, externalId, name, countryId: country.id },
      }),
    );
    await prisma.teamSeason.upsert({
      where: { teamId_seasonId: { teamId: teams[index]!.id, seasonId: season.id } },
      update: {},
      create: { teamId: teams[index]!.id, seasonId: season.id },
    });
  }

  // Calendario sintético relativo a hoy: dos partidos jugados y dos próximos (horas en UTC).
  const day = 24 * 60 * 60 * 1000;
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const fixtures = [
    { ext: 'syn-fx-1', home: 0, away: 1, at: new Date(today.getTime() - 3 * day + 20 * 3600e3), score: [2, 1] },
    { ext: 'syn-fx-2', home: 2, away: 3, at: new Date(today.getTime() - 3 * day + 22 * 3600e3), score: [0, 0] },
    { ext: 'syn-fx-3', home: 1, away: 2, at: new Date(today.getTime() + 1 * day + 1 * 3600e3), score: null },
    { ext: 'syn-fx-4', home: 3, away: 0, at: new Date(today.getTime() + 2 * day + 23 * 3600e3), score: null },
  ] as const;

  for (const fx of fixtures) {
    const data = {
      seasonId: season.id,
      round: 'Jornada sintética',
      kickoffAt: fx.at,
      statusCode: fx.score ? 'FT' : 'NS',
      homeTeamId: teams[fx.home]!.id,
      awayTeamId: teams[fx.away]!.id,
      homeGoals: fx.score?.[0] ?? null,
      awayGoals: fx.score?.[1] ?? null,
      isSynthetic: true,
      fetchedAt,
    };
    await prisma.fixture.upsert({
      where: { provider_externalId: { provider: SYNTHETIC, externalId: fx.ext } },
      update: data,
      create: { ...data, provider: SYNTHETIC, externalId: fx.ext },
    });
  }
}

async function main(): Promise<void> {
  await seedReferenceData();
  await seedSyntheticFootball();
  const [roles, fixtures] = await Promise.all([
    prisma.role.count({ where: { organizationId: null } }),
    prisma.fixture.count({ where: { isSynthetic: true } }),
  ]);
  console.log(`Seed completado: ${roles} roles de sistema, ${fixtures} partidos sintéticos.`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
