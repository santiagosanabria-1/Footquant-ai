# FootQuant AI — Integración con proveedores deportivos

Estado: **diseño aprobable; contrato del proveedor PENDIENTE DE VERIFICACIÓN**

> **Aviso de verificación.** El 2026-12-04 las páginas oficiales `https://www.api-football.com/documentation-v3` y `https://api-sports.io/documentation/football/v3` devolvieron HTTP 403 con verificación anti-bots de Cloudflare a las herramientas automatizadas. No se ha sorteado esa protección. Por tanto **ningún endpoint, header, campo ni límite de este documento está verificado**. Lo marcado con ⚠ procede de conocimiento previo y debe confirmarse antes de escribir el adaptador (puerta de entrada de la Fase 3). Cómo desbloquearlo: el usuario abre la documentación en su navegador y la exporta/pega, o se valida con su API key contra el endpoint de estado de cuenta.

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

Firmas definitivas se fijan en Fase 3 tras verificar qué consultas en lote ofrece la API (p. ej. si varios ids de partido caben en una sola llamada, lo que cambia el coste de cuota drásticamente).

## 2. Mapa tentativo de recursos ⚠

| Necesidad | Endpoint recordado (⚠ verificar) |
|---|---|
| Base URL | `https://v3.football.api-sports.io` ⚠ |
| Autenticación | header `x-apisports-key` ⚠ (variante RapidAPI con headers distintos ⚠) |
| Estado de cuenta/cuota | `/status` ⚠ |
| Países | `/countries` ⚠ |
| Competiciones y temporadas | `/leagues`, `/leagues/seasons` ⚠ — objeto `coverage` por temporada ⚠ |
| Equipos | `/teams`, `/teams/statistics` ⚠ |
| Jugadores | `/players` (paginado ⚠), `/players/squads` ⚠ |
| Partidos | `/fixtures` (por `league`+`season`, `date`, `ids` ⚠), `/fixtures/rounds` ⚠ |
| Enfrentamientos | `/fixtures/headtohead` ⚠ |
| Estadísticas de partido | `/fixtures/statistics` ⚠ |
| Eventos | `/fixtures/events` ⚠ |
| Alineaciones | `/fixtures/lineups` ⚠ |
| Estadísticas por jugador en partido | `/fixtures/players` ⚠ |
| Clasificaciones | `/standings` ⚠ |
| Lesiones | `/injuries` ⚠ |
| Cabeceras de cuota | `x-ratelimit-requests-remaining`, `X-RateLimit-Remaining` ⚠ |
| Sobre de respuesta | `get`, `parameters`, `errors`, `results`, `paging`, `response` ⚠ — `errors` puede venir con HTTP 200 ⚠ |

Implicación de diseño aunque los nombres cambien: el adaptador **valida cada respuesta con Zod** y trata `errors` no vacío como fallo aunque el HTTP sea 200.

## 3. Pipeline de resiliencia (orden de aplicación)

```
caso de uso
  → Deduplicador (single-flight por clave canónica: endpoint + params ordenados)
  → Caché Redis (TTL por recurso, ver §4)
  → QuotaLedger.reserve(1)  — falla rápido con QuotaExhausted
  → RateLimiter (token bucket por minuto, configurable)
  → CircuitBreaker (abre tras N fallos/ventana; half-open con 1 sonda)
  → Retry con backoff exponencial + jitter (solo 429/5xx/timeout; máx. 3)
  → HTTP (timeout 10 s)
  → Validación Zod + detección de incompletos
  → registro en api_request_log (siempre, éxito o error)
```

- Un reintento **consume cuota**: el ledger reserva por intento, no por operación.
- 4xx distintos de 429 no se reintentan.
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

## 5. Presupuesto de cuota con plan Free (100/día ⚠)

Asignación diaria inicial (configurable en Admin):

| Partida | Solicitudes |
|---|---|
| Partidos del día (1 llamada por fecha, todas las competiciones ⚠) | 4 |
| Calendario/resultados de competiciones seguidas (≈8 × 2) | 16 |
| Detalle post-partido (stats + eventos + lineups por partido) | ≈45 (≈15 partidos × 3) |
| Clasificaciones | 8 |
| Lesiones / plantillas / otros | 12 |
| **Reserva de seguridad (no asignable)** | **15** |

Reglas: las acciones de usuario nunca gastan cuota directamente (encolan); si el presupuesto restante < reserva, solo se ejecutan jobs de prioridad alta; el contador se reconcilia con el valor real del proveedor (`/status` o headers ⚠) para no depender solo del conteo propio.

## 6. Riesgos del proveedor

1. **Restricción de temporadas en plan Free** (⚠ recuerdo que el plan gratuito limita las temporadas accesibles). Si se confirma y excluye la temporada actual, la Fase 3 requiere plan Pro. Precio Pro ⚠ no verificado; debe caber en 20 USD/mes o se replantea el presupuesto.
2. **Cobertura desigual por competición**: muchas ligas no tienen estadísticas o alineaciones. Se lee la cobertura declarada y se mide la observada (`data_coverage`).
3. **Licencia**: derechos de redistribución/uso comercial no verificados → bloquean la Fase 8, no el uso personal.
4. **Zona horaria**: almacenar `kickoff_at` en UTC desde el timestamp de la fuente; no usar el parámetro de zona horaria del proveedor para almacenar ⚠.

## 7. Contract tests

- Fixtures JSON **sintéticos** con nombres `*.synthetic.json` y campo `"_synthetic": true`, construidos a partir de la forma documentada (una vez verificada).
- Opcional y manual: script `pnpm --filter api contract:record` que captura 1 respuesta real por endpoint con la key del usuario, guardada fuera del repo; nunca en CI.

## 8. Proveedores futuros

Cualquier proveedor adicional implementa el mismo puerto y se selecciona por configuración. La tabla de entidades guarda `provider` para permitir varias fuentes y reconciliación futura.
