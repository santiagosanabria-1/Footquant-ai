import { z } from 'zod';

/**
 * Esquemas Zod de API-Football. Solo incluyen campos verificados en la documentación oficial
 * (docs/API_INTEGRATION.md §2, ✅). Lo marcado ❓ se acepta de forma defensiva.
 * La nulabilidad no está documentada: los campos que no son claves se aceptan como null.
 * Sin `transform`: el cliente vuelve a aplicar los esquemas sobre la caché.
 */
const id = z.number().int().nonnegative();
const text = z.string().nullish();
const int = z.number().int().nullish();

export const statusSchema = z.object({
  subscription: z.object({ plan: text, end: text, active: z.boolean().nullish() }),
  requests: z.object({
    current: z.number().int().nonnegative(),
    limit_day: z.number().int().positive(),
  }),
});

export const leagueItemSchema = z.object({
  league: z.object({ id, name: z.string(), type: text, logo: text }),
  country: z.object({ name: z.string(), code: text, flag: text }).nullish(),
  seasons: z.array(
    z.object({
      year: z.number().int().min(1800).max(3000),
      start: text,
      end: text,
      current: z.boolean().nullish(),
      coverage: z.record(z.string(), z.unknown()).nullish(),
    }),
  ),
});

const scorePair = z.object({ home: int, away: int });
const teamSide = z.object({ id, name: z.string(), logo: text });

export const fixtureItemSchema = z.object({
  fixture: z.object({
    id,
    referee: text,
    timestamp: z.number().int(),
    venue: z.object({ id: id.nullish(), name: text, city: text }).nullish(),
    status: z.object({ short: z.string().min(1), elapsed: int }),
  }),
  league: z.object({ id, season: z.number().int(), round: text }),
  teams: z.object({ home: teamSide, away: teamSide }),
  goals: scorePair,
  score: z.object({
    halftime: scorePair.nullish(),
    fulltime: scorePair.nullish(),
    extratime: scorePair.nullish(),
    penalty: scorePair.nullish(),
  }),
});

// El objeto `team` de los recursos de partido se valida solo por su id.
const teamRef = z.object({ id, name: text });
const playerRef = z.object({ id: id.nullish(), name: text }).nullish();

export const teamStatisticsSchema = z.object({
  team: teamRef,
  statistics: z.array(
    z.object({ type: z.string().min(1), value: z.union([z.number(), z.string(), z.null()]) }),
  ),
});

export const eventSchema = z.object({
  time: z.object({ elapsed: z.number().int(), extra: int }),
  team: teamRef.nullish(),
  player: playerRef,
  assist: playerRef,
  type: z.string().min(1),
  detail: text,
  comments: text,
});

const lineupEntry = z.object({
  player: z.object({ id: id.nullish(), name: text, number: int, pos: text, grid: text }),
});

export const lineupSchema = z.object({
  team: teamRef,
  formation: text,
  startXI: z.array(lineupEntry).nullish(),
  substitutes: z.array(lineupEntry).nullish(),
  // Forma de `coach` no documentada (❓): solo se lee `name` si existe.
  coach: z.object({ name: text }).nullish(),
});

export const fixturePlayersSchema = z.object({
  team: teamRef,
  players: z.array(
    z.object({ player: z.object({ id: id.nullish(), name: text }), statistics: z.unknown() }),
  ),
});

export const fixtureDetailItemSchema = fixtureItemSchema.extend({
  statistics: z.array(teamStatisticsSchema).nullish(),
  events: z.array(eventSchema).nullish(),
  lineups: z.array(lineupSchema).nullish(),
  players: z.array(fixturePlayersSchema).nullish(),
});

const record = z.object({
  played: z.number().int(),
  win: z.number().int(),
  draw: z.number().int(),
  lose: z.number().int(),
  goals: z.object({ for: z.number().int(), against: z.number().int() }),
});

export const standingRowSchema = z.object({
  rank: z.number().int(),
  team: teamSide,
  points: z.number().int(),
  goalsDiff: z.number().int(),
  group: text,
  form: text,
  description: text,
  all: record,
});

export const standingsResponseSchema = z.array(
  z.object({
    league: z.object({
      id,
      season: z.number().int(),
      standings: z.array(z.array(standingRowSchema)),
    }),
  }),
);

/** Listas cuyos elementos se validan uno a uno (un elemento inválido no tumba el lote). */
export const looseArray = z.array(z.unknown());
