# FootQuant AI — Diseño de base de datos

Versión 0.1 · PostgreSQL (vía Docker) · Prisma 7.10.x · Estado: **pendiente de aprobación**

## 1. Convenciones

- Tablas y columnas en `snake_case` (Prisma `@@map`/`@map`); modelos Prisma en `PascalCase`.
- PK `id uuid` (UUID v7 generado en aplicación para orden temporal) en tablas propias.
- Entidades deportivas: `UNIQUE (provider, external_id)` → upserts idempotentes.
- Todas las fechas `timestamptz` en **UTC**. La conversión a America/Bogota ocurre solo en la UI.
- Columnas de procedencia en datos deportivos: `provider`, `external_id`, `fetched_at`, `source_updated_at` (si la fuente la da), `is_synthetic boolean default false`.
- `created_at`, `updated_at` en todas las tablas.
- Borrado lógico (`deleted_at`) solo en entidades de usuario; los datos deportivos no se borran, se versionan.
- Migraciones: solo con `prisma migrate`; nunca `db push` fuera de desarrollo efímero.
- Enumeraciones como `enum` de PostgreSQL solo cuando son estables (p. ej. `data_kind`); estados del proveedor como `text` + tabla de referencia para no acoplarse a sus códigos.

## 2. Diagrama lógico (resumen)

```
organization ─< membership >─ app_user ─< session
      │              │
      │              └─ role ─< role_permission >─ permission
      ├─< favorite_team >─ team
      ├─< tracked_competition >─ competition
      └─< experiment ─< experiment_run >─ model_version

country ─< competition ─< season ─< fixture >─ team (home/away)
                            │         ├─< fixture_team_stat
                            │         ├─< fixture_event
                            │         ├─< lineup ─< lineup_player >─ player
                            │         ├─< fixture_player_stat >─ player
                            │         └─ referee, venue
                            ├─< standing_snapshot ─< standing_row >─ team
                            ├─< team_season (plantilla) >─ team
                            └─< injury >─ player, team
                     player ─< player_season_stat

model ─< model_version ─< model_evaluation ─< calibration_bin
                     └─< prediction >─ fixture

api_request_log · quota_usage_daily · sync_job · sync_run · data_coverage · audit_log · app_setting
```

## 3. Entidades

### 3.1 Identidad y organizaciones

| Tabla | Columnas clave | Restricciones / índices |
|---|---|---|
| `organization` | id, name, slug, plan (`personal` por ahora) | UNIQUE(slug) |
| `app_user` | id, email (citext), password_hash, display_name, status, failed_login_count, locked_until, last_login_at | UNIQUE(email) |
| `membership` | id, organization_id, user_id, role_id | UNIQUE(organization_id, user_id) |
| `role` | id, organization_id NULL (NULL = rol de sistema), key, name | UNIQUE(organization_id, key) |
| `permission` | id, key (`fixtures:read`, `admin:sync:run`, …) | UNIQUE(key) |
| `role_permission` | role_id, permission_id | PK compuesta |
| `session` | id, user_id, organization_id, token_hash (SHA-256), expires_at, revoked_at, ip, user_agent | UNIQUE(token_hash); idx(user_id) |
| `favorite_team` | organization_id, user_id, team_id | PK compuesta |
| `tracked_competition` | organization_id, competition_id, season_id, priority, sync_enabled | PK(organization_id, competition_id) |

### 3.2 Catálogo deportivo

| Tabla | Columnas clave | Restricciones / índices |
|---|---|---|
| `country` | id, name, code (ISO si existe), flag_url | UNIQUE(provider, external_id) o UNIQUE(name) según la fuente |
| `competition` | id, country_id, name, type (liga/copa), logo_url | UNIQUE(provider, external_id); idx(country_id) |
| `season` | id, competition_id, year, starts_on, ends_on, is_current, coverage jsonb | UNIQUE(competition_id, year) |
| `venue` | id, name, city, capacity | UNIQUE(provider, external_id) |
| `team` | id, name, short_name, country_id, venue_id, logo_url, founded | UNIQUE(provider, external_id); idx trigram(name) para búsqueda |
| `player` | id, name, first_name, last_name, birth_date, nationality, height_cm, weight_kg, photo_url | UNIQUE(provider, external_id); idx trigram(name) |
| `team_season` | team_id, season_id | PK compuesta |
| `squad_member` | team_id, season_id, player_id, position, shirt_number | UNIQUE(team_id, season_id, player_id) |
| `referee` | id, name | UNIQUE(name) — la fuente puede no dar id (por verificar) |
| `fixture` | id, season_id, round, kickoff_at, status_code, status_elapsed, home_team_id, away_team_id, venue_id, referee_id, home_goals, away_goals, ht_home, ht_away, et_*, pen_* | UNIQUE(provider, external_id); idx(kickoff_at); idx(season_id, kickoff_at); idx(home_team_id, kickoff_at); idx(away_team_id, kickoff_at); CHECK(home_team_id <> away_team_id) |
| `fixture_team_stat` | fixture_id, team_id, stat_key, value_numeric, value_text | UNIQUE(fixture_id, team_id, stat_key) |
| `fixture_event` | id, fixture_id, team_id, player_id, assist_player_id, minute, extra_minute, type, detail | UNIQUE(fixture_id, provider_event_hash) — la fuente no da id de evento (por verificar) |
| `lineup` | id, fixture_id, team_id, formation, coach_name | UNIQUE(fixture_id, team_id) |
| `lineup_player` | lineup_id, player_id, is_starter, position, grid, shirt_number | UNIQUE(lineup_id, player_id) |
| `fixture_player_stat` | fixture_id, player_id, team_id, minutes, rating, goals, assists, shots_total, shots_on, … | UNIQUE(fixture_id, player_id) |
| `player_season_stat` | player_id, team_id, season_id, appearances, minutes, goals, assists, shots_total, … , fetched_at | UNIQUE(player_id, team_id, season_id) |
| `injury` | id, player_id, team_id, fixture_id NULL, type, reason, reported_at | UNIQUE(player_id, fixture_id, reason) |
| `standing_snapshot` | id, season_id, taken_at, round NULL | idx(season_id, taken_at) |
| `standing_row` | snapshot_id, team_id, group_name, rank, points, played, win, draw, loss, goals_for, goals_against, form | UNIQUE(snapshot_id, group_name, team_id) |

Estadísticas de partido en formato **largo** (`stat_key`) porque el conjunto de métricas depende de la cobertura de cada competición; se exponen como vistas tipadas para las consultas frecuentes.

### 3.3 Modelos estadísticos

| Tabla | Columnas clave | Notas |
|---|---|---|
| `model` | id, key (`poisson`, `dixon_coles`, `elo`, `logreg`, …), name, family | UNIQUE(key) |
| `model_version` | id, model_id, version, code_hash, params jsonb, dataset_hash, train_from, train_to, as_of, seed, artifact_path, status | UNIQUE(model_id, version) |
| `model_evaluation` | id, model_version_id, scope (competición/temporada), split (`walk_forward`), brier, log_loss, mae, rmse, n_samples, baseline_key, baseline_brier, baseline_log_loss, evaluated_at | Toda estimación mostrada debe referenciar una evaluación |
| `calibration_bin` | evaluation_id, bin_lower, bin_upper, mean_predicted, observed_frequency, count | |
| `prediction` | id, model_version_id, fixture_id, data_kind (`estimate` \| `simulation`), payload jsonb, created_at, as_of | UNIQUE(model_version_id, fixture_id) |
| `experiment` / `experiment_run` | organización, configuración, estado, métricas | Model Lab |

`data_kind` (enum): `observed`, `estimate`, `simulation`, `synthetic`.

### 3.4 Operación y auditoría

| Tabla | Columnas clave | Notas |
|---|---|---|
| `api_request_log` | id, provider, endpoint, params_hash, status_code, duration_ms, from_cache, quota_cost, error_code, requested_at | idx(requested_at); retención configurable (p. ej. 90 días) |
| `quota_usage_daily` | provider, usage_date (UTC del proveedor, por verificar), used, limit, reserved | PK(provider, usage_date) |
| `sync_job` | id, kind, competition_id, season_id, schedule, enabled | Definición |
| `sync_run` | id, sync_job_id, started_at, finished_at, status, requests_used, records_upserted, error | Historial |
| `data_coverage` | season_id, resource (`fixtures`, `statistics`, `lineups`, `events`, `players`, `injuries`, `standings`), provider_flag, observed_ratio, last_checked_at | Indicador de cobertura por competición |
| `audit_log` | id, organization_id, actor_user_id, action, target_type, target_id, metadata jsonb, ip, created_at | Solo inserción (sin UPDATE/DELETE para el rol de la app) |
| `app_setting` | organization_id, key, value jsonb | |

## 4. Roles de base de datos

| Rol | Uso | Permisos |
|---|---|---|
| `footquant_migrator` | `prisma migrate` | DDL |
| `footquant_app` | apps/api | DML; sin UPDATE/DELETE en `audit_log` |
| `footquant_analytics_ro` | analytics-engine | SELECT solo en tablas deportivas y de modelos |

## 5. Idempotencia

- Upserts por `(provider, external_id)` dentro de transacción por lote.
- `fixture_event` sin id externo → hash determinista de (fixture, minuto, extra, tipo, detalle, jugador).
- Snapshots de clasificación: se inserta nuevo snapshot solo si cambia el contenido (hash), evitando duplicados.

## 6. Pendiente de verificar con la documentación del proveedor

Nombres reales de campos, si el árbitro y los eventos traen id, códigos de estado de partido y la zona horaria del reinicio de cuota. El esquema final de la Fase 1 se ajustará a la respuesta real y se documentará en un ADR.
