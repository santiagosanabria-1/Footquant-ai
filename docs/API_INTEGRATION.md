# FootQuant AI — Integración con proveedores deportivos

Estado: **contrato verificado contra la documentación oficial (API-FOOTBALL 3.9.3) el 2026-12-04**

> **Fuente de la verificación.** Documentación oficial `https://www.api-football.com/documentation-v3` y su especificación OpenAPI (`/public/doc/openapi.yaml`, versión 3.9.3), leídas en el navegador del usuario (Claude in Chrome) tras superar el usuario la verificación de Cloudflare; y página de precios `https://www.api-football.com/pricing`. Los ✅ están confirmados en esa fuente. Los ❓ siguen sin confirmar (la documentación no los describe) y se tratan de forma defensiva; se cierran con una llamada real con la API key del usuario.

## 1. Puerto `FootballDataProvider`

Independiente del proveedor. Devuelve **modelos de dominio normalizados**, no respuestas crudas.

```ts
interface FootballDataProvider {
  readonly id: ProviderId;                       // 'api-football'
  getAccountStatus(): Promise<ProviderAccountStatus>;   // cuota y plan
  listCountries(): Promise<Country[]>;
  listCompetitions(q: CompetitionQuery): Promise<CompetitionWithSeasons[]>;
  listTeams(q: { competitionExtId: string; season: number }): Promise<Team[]>;
  listSquad(q: { teamExtId: string }): Promise<SquadMember[]>;
  listPlayersSeasonStats(q: PlayerStatsQuery): Promise<Page<PlayerSeasonStat>>;
  listFixtures(q: FixtureQuery): Promise<Fixture[]>;     // por liga+temporada, por fecha, por ids
  getFixtureStatistics(fixtureExtId: string): Promise<FixtureTeamStat[]>;
  getFixtureEvents(fixtureExtId: string): Promise<FixtureEvent[]>;
  getFixtureLineups(fixtureExtId: string): Promise<Lineup[]>;
  getFixturePlayerStats(fixtureExtId: string): Promise<FixturePlayerStat[]>;
  getHeadToHead(q: { teamA: string; teamB: string; last?: number }): Promise<Fixture[]>;
  getStandings(q: { competitionExtId: string; season: number }): Promise<StandingTable[]>;
  listInjuries(q: InjuryQuery): Promise<Injury[]>;
}
```

Las firmas se ajustan a lo verificado: el detalle de partido se obtiene **en lote** con `/fixtures?ids=` (hasta 20 partidos por llamada, con eventos, alineaciones, estadísticas y jugadores), así que `getFixtureStatistics/Events/Lineups/PlayerStats` por separado pasan a ser una sola operación `getFixtureDetails(ids[≤20])`. Los endpoints individuales quedan como alternativa.

## 2. Mapa de recursos (verificado)

| Necesidad | Contrato | Estado |
|---|---|---|
| Base URL | `https://v3.football.api-sports.io/` | ✅ |
| Autenticación | header `x-apisports-key`. Solo se admiten peticiones **GET** y solo ese header: otros headers o métodos devuelven error (cuidado con clientes que añaden headers por defecto) | ✅ |
| Estado de cuenta | `/status` → `response.account`, `response.subscription {plan, end, active}`, `response.requests {current, limit_day}`. **No consume cuota diaria** | ✅ |
| Países | `/countries` | ✅ |
| Competiciones | `/leagues` (filtros `id`, `name`, `country`, `code`, `season`, `team`, `type` league/cup, `current`, `search`, `last`) → `league {id, name, type, logo}`, `country {name, code, flag}`, `seasons[] {year, start, end, current, coverage}` | ✅ |
| Cobertura | `seasons[].coverage {fixtures {events, lineups, statistics_fixtures, statistics_players}, standings, players, top_scorers, top_assists, top_cards, injuries, predictions, odds}`. Refleja lo disponible **en el momento de la llamada** (todo `false` antes de empezar la temporada), puede variar por temporada y `true` no garantiza el 100 % de los datos | ✅ |
| Temporadas | `/leagues/seasons`. La temporada es el **año de inicio** en 4 dígitos (2018-2019 → `2018`) | ✅ |
| Equipos | `/teams` → `team {id, name, code, country, founded, national, logo}`, `venue {id, name, address, city, capacity, surface, image}`; además `/teams/statistics`, `/teams/seasons` | ✅ |
| Jugadores | `/players`, `/players/squads`, `/players/profiles`, `/players/teams` | ✅ (campos de `/players` sin revisar: Fase 4) |
| Jornadas | `/fixtures/rounds?league&season` → lista de cadenas (`"Regular Season - 14"`); parámetro `dates` opcional | ✅ |
| Partidos | `/fixtures` con `id`, `ids` (**máx. 20**, `id-id-id`), `live`, `date`, `league`, `season`, `team`, `last`, `next`, `from`, `to`, `round`, `status` (varios: `NS-PST-FT`), `venue`, `timezone` | ✅ |
| Forma de un partido | `fixture {id, referee, timezone, date (ISO con offset), timestamp (unix s), periods {first, second}, venue {id, name, city}, status {long, short, elapsed, extra}}`, `league {id, name, country, logo, flag, season, round}`, `teams {home, away: {id, name, logo, winner}}`, `goals {home, away}`, `score {halftime, fulltime, extratime, penalty: {home, away}}` | ✅ |
| Estados de partido | Programado: `TBD`, `NS`. En juego: `1H`, `HT`, `2H`, `ET`, `BT`, `P`, `SUSP`, `INT`, `LIVE`. Terminado: `FT`, `AET`, `PEN`. Otros: `PST` (aplazado), `CANC`, `ABD`, `AWD`, `WO` | ✅ |
| Enfrentamientos | `/fixtures/headtohead?h2h=ID-ID` (+ `last`, `next`, `league`, `season`, `status`, `from`, `to`…) | ✅ |
| Estadísticas de partido | `/fixtures/statistics?fixture` (+ `team`, `type`, `half`; datos de medio tiempo desde 2024) → `[{team, statistics: [{type, value}]}]`. `value` es **número, texto con `%` (`"32%"`) o `null`** | ✅ |
| Eventos | `/fixtures/events?fixture` → `time {elapsed, extra}`, `team`, `player {id, name}`, `assist {id, name}`, `type` (`Goal`, `Card`, `subst`, `Var`), `detail`, `comments`. VAR desde 2020-2021 | ✅ |
| Alineaciones | `/fixtures/lineups?fixture` → `team {…, colors}`, `formation`, `startXI[].player {id, name, number, pos, grid}`, `substitutes[]`, `coach`. Disponibles 20-40 min antes del partido si la competición lo cubre | ✅ |
| Jugadores en partido | `/fixtures/players?fixture` → `team`, `players[] {player, statistics[] {games, offsides, shots, goals, passes, tackles…}}` | ✅ |
| Clasificaciones | `/standings?league&season` → `league.standings` es una **lista de tablas** (grupos/fases): `rank, team, points, goalsDiff, group, form, status, description, all/home/away {played, win, draw, lose, goals {for, against}}, update` | ✅ |
| Lesiones | `/injuries` (también `ids` de varios partidos) → `player {id, name, photo, type, reason}`, `team`, `fixture`, `league` | ✅ |
| Cabeceras de cuota | `x-ratelimit-requests-limit` / `x-ratelimit-requests-remaining` (por día); `X-RateLimit-Limit` / `X-RateLimit-Remaining` (por minuto) | ✅ |
| Límite por minuto | Depende del plan; no está publicado, se lee de `X-RateLimit-Limit`. Superarlo o generar picos puede causar **bloqueo temporal o permanente por el firewall sin aviso** | ✅ |
| Sobre de respuesta | `get`, `parameters`, `errors`, `results`, `paging {current, total}`, `response` | ✅ |
| Códigos HTTP | `200`, `204` (sin contenido), `499` (timeout), `500` | ✅ |
| Formato de `errors` en fallo | La documentación solo muestra `errors: []` en éxito; no describe el fallo (¿array u objeto?, ¿con HTTP 200?) | ❓ |
| Logos/imágenes | `media.api-sports.io` — no consumen cuota pero tienen límite por segundo/minuto; los derechos de marca pertenecen a terceros | ✅ |

Implicaciones de diseño: el adaptador **valida cada respuesta con Zod**, trata `errors` no vacío (array u objeto) como fallo aunque el HTTP sea 200, y almacena `kickoff_at` desde `fixture.timestamp` (UTC) sin usar el parámetro `timezone`.

## 3. Pipeline de resiliencia (orden de aplicación, ADR-0013)

```
caso de uso
  → Deduplicador (single-flight por clave canónica: endpoint + params ordenados)
  → Caché Redis (TTL por recurso, ver §4; se revalida con Zod al leer)
  → por cada intento (máx. 3):
      → CircuitBreaker (abre tras 5 fallos; 60 s abierto; half-open con 1 sonda)
      → RateLimiter (ventana por minuto en Redis, fail-closed; se ajusta a X-RateLimit-Limit × 0,8)
      → QuotaLedger.reserve(1) en PostgreSQL — falla rápido con QuotaExhausted
      → HTTP (timeout 10 s)
      → Validación Zod del sobre; `errors` no vacío = fallo sin reintento
      → registro en api_request_log (siempre: éxito, error, caché o rechazo local)
  → backoff exponencial con full jitter (1–8 s) solo ante 429, 499, 5xx, timeout o red
```

- La cuota se reserva lo más tarde posible: un circuito abierto o una espera del limitador no la gastan.
- Un reintento **consume cuota**: el ledger reserva por intento, no por operación.
- 4xx distintos de 429 no se reintentan.
- `/status` tiene coste 0 y reconcilia el contador (solo hacia arriba).
- Circuit breaker abierto → la API sirve datos locales con su `lastSyncedAt`.

## 4. Caché y frecuencia (valores iniciales, configurables)

| Recurso | TTL caché | Frecuencia de sync |
|---|---|---|
| Países, competiciones/temporadas | 7 días | semanal |
| Equipos, plantillas | 7 días | semanal |
| Calendario de la temporada | 12 h | 2×/día por competición seguida |
| Partidos de hoy (por fecha) | 15 min en ventana de partido; 6 h fuera | ver presupuesto |
| Estadísticas/eventos/alineaciones de partido terminado | permanente (inmutable salvo corrección) | 1 vez tras finalizar (+1 reintento a las 24 h si incompleto) |
| Clasificación | 6 h | tras cada jornada |
| Lesiones | 12 h | diaria |
| Estadísticas de temporada de jugadores | 24 h | semanal (paginado: costoso) |

## 5. Presupuesto de cuota con plan Free (100/día ✅)

Asignación diaria inicial (configurable en Admin). El lote `/fixtures?ids=` (≤20 partidos con detalle completo) reduce el coste del detalle post-partido de ≈45 a ≈2 solicitudes:

| Partida | Solicitudes |
|---|---|
| Partidos del día (`/fixtures?date=`, 1 llamada por fecha, todas las competiciones) | 4 |
| Calendario/resultados de competiciones seguidas (≈8 × 2) | 16 |
| Detalle post-partido en lote (`ids`, 20 partidos por llamada) | ≈4 |
| Clasificaciones | 8 |
| Lesiones / plantillas / otros | 12 |
| Sin asignar (margen para reintentos y backfill) | 41 |
| **Reserva de seguridad (no asignable)** | **15** |

Reglas: las acciones de usuario nunca gastan cuota directamente (encolan); si el presupuesto restante < reserva, solo se ejecutan jobs de prioridad alta; el contador se reconcilia con el valor real del proveedor (`/status`, que no consume cuota, y las cabeceras `x-ratelimit-requests-remaining`) para no depender solo del conteo propio. El ritmo por minuto se adapta a `X-RateLimit-Limit` con margen, para no disparar el bloqueo del firewall.

## 6. Riesgos del proveedor

1. **Restricción de temporadas en plan Free** ✅: la página de precios indica que todos los planes incluyen todas las competiciones y endpoints, pero que el Free está "limitado en temporadas disponibles", sin decir cuáles ❓. Se comprueba con la key del usuario (`/leagues?id=…` y un `/fixtures` de la temporada actual). Si excluye la temporada actual, hace falta **Pro: 16 USD/mes, 7 500 solicitudes/día** ✅ (cabe en el presupuesto de 20 USD). Otros planes: Ultra 26 USD (75 000/día), Mega 36 USD (150 000/día).
2. **Cobertura desigual por competición**: muchas ligas no tienen estadísticas o alineaciones. Se lee la cobertura declarada y se mide la observada (`data_coverage`).
3. **Licencia**: derechos de redistribución/uso comercial no verificados → bloquean la Fase 8, no el uso personal.
4. **Zona horaria**: almacenar `kickoff_at` en UTC desde el timestamp de la fuente; no usar el parámetro de zona horaria del proveedor para almacenar (`fixture.timestamp` en segundos unix ✅).

## 7. Contract tests

- Fixtures JSON **sintéticos** con nombres `*.synthetic.json` y campo `"_synthetic": true`, construidos a partir de la forma documentada (una vez verificada).
- Opcional y manual: script `pnpm --filter api contract:record` que captura 1 respuesta real por endpoint con la key del usuario, guardada fuera del repo; nunca en CI.

## 8. Proveedores futuros

Cualquier proveedor adicional implementa el mismo puerto y se selecciona por configuración. La tabla de entidades guarda `provider` para permitir varias fuentes y reconciliación futura.
