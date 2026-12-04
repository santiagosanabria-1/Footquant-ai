# FootQuant AI — Arquitectura técnica

Versión 0.1 · Fase 0 · Estado: **pendiente de aprobación**

## 1. Vista de contexto

```
            Navegador (es-CO, America/Bogota)
                       │  HTTPS, cookie de sesión HttpOnly
                       ▼
   ┌──────────────────────────────────────┐
   │ apps/web  — Next.js 16 (App Router)  │  Server Components; proxy /api → api
   └──────────────────┬───────────────────┘
                      │ REST (mismo origen vía rewrite)
                      ▼
   ┌──────────────────────────────────────┐        ┌──────────────────────────┐
   │ apps/api — NestJS 12 (hexagonal)     │──HTTP─▶│ services/analytics-engine│
   │  REST + OpenAPI, auth, RBAC, sync    │ interno│ FastAPI (Python)         │
   └───┬───────────┬──────────────┬───────┘ token  └──────────┬───────────────┘
       │           │              │                            │ rol SQL solo lectura
       ▼           ▼              ▼                            ▼
   PostgreSQL    Redis       API-Football              PostgreSQL (mismo cluster)
   (Prisma)   (caché, colas   (API-Sports)
              BullMQ, cuota)
```

Reglas de frontera:

- El navegador **solo** habla con `apps/web`/`apps/api`. Nunca con API-Football ni con el engine.
- La API key del proveedor vive únicamente en el proceso `apps/api` (variables de entorno).
- El engine no es accesible desde fuera de la red de Docker; se autentica con un token de servicio.

## 2. Estructura del monorepo

```
footquant-ai/
├─ apps/
│  ├─ web/                    Next.js, UI en español
│  └─ api/                    NestJS hexagonal
├─ services/
│  └─ analytics-engine/       FastAPI + NumPy/Pandas/SciPy/scikit-learn
├─ packages/
│  ├─ ui/                     Componentes shadcn/ui adaptados + tokens + wrapper ECharts
│  ├─ types/                  Tipos TS compartidos (DTO públicos de la API)
│  ├─ validation/             Esquemas Zod compartidos (web ↔ api)
│  └─ config/                 tsconfig, eslint, prettier, tailwind preset
├─ infrastructure/
│  ├─ docker/                 compose.yaml, Dockerfiles
│  └─ github/                 (workflows se ubican en .github/workflows)
├─ docs/                      SRS, arquitectura, ADRs…
├─ turbo.json · pnpm-workspace.yaml · package.json
└─ .env.example
```

El engine es Python y **no** forma parte del grafo de pnpm; Turborepo lo orquesta mediante scripts `package.json` mínimos que invocan el venv (o se ejecuta solo vía Docker). Los contratos web↔api se comparten en TS; los contratos api↔engine se definen en OpenAPI generado por FastAPI y se validan con contract tests.

## 3. apps/api — Arquitectura hexagonal

Módulos NestJS **por contexto de dominio**, cada uno con tres capas:

```
src/modules/<contexto>/
├─ domain/          Entidades, value objects, reglas. TS puro: sin Nest, Prisma ni HTTP.
├─ application/     Casos de uso + puertos (interfaces). Orquesta dominio.
└─ infrastructure/  Adaptadores: controladores HTTP, repositorios Prisma, clientes externos, processors BullMQ.
```

Dirección de dependencias: `infrastructure → application → domain`. Se impone con reglas de import en ESLint (`no-restricted-imports` por ruta).

### 3.1 Contextos

| Contexto | Responsabilidad | Puertos principales |
|---|---|---|
| `identity` | Usuarios, sesiones, organizaciones, roles/permisos | `UserRepository`, `SessionStore`, `PasswordHasher` |
| `football` | Catálogo deportivo: países, competiciones, temporadas, equipos, jugadores, partidos, estadísticas | `CompetitionRepository`, `FixtureRepository`, … |
| `ingestion` | Sincronización con proveedores, cuota, cobertura | `FootballDataProvider`, `QuotaLedger`, `SyncRunRepository`, `ProviderCache` |
| `analytics` | Pasarela al engine, registro de modelos y evaluaciones | `StatisticsEngine`, `ModelRegistry` |
| `explanations` | Textos explicativos | `AIProvider` (impl. inicial: `TemplateExplanationProvider`) |
| `administration` | Estado de servicios, auditoría, configuración | `AuditLog`, `HealthProbe`, `SettingsRepository` |

### 3.2 Flujo de una lectura (ej. partidos del día)

1. `GET /v1/fixtures?date=2026-12-04&tz=America/Bogota` → controlador valida con Zod (`packages/validation`).
2. Caso de uso `ListFixturesByDate` consulta `FixtureRepository` (datos locales). **Las lecturas de usuario no llaman al proveedor.**
3. Respuesta incluye `lastSyncedAt` y `coverage` para que la UI muestre frescura.
4. Si los datos están vencidos, se encola (deduplicado) un job de sync; la UI no espera al proveedor.

### 3.3 Flujo de sincronización

```
Scheduler (BullMQ repeatable) ─▶ cola "sync" ─▶ SyncProcessor
   └─ caso de uso SyncCompetitionFixtures
        ├─ QuotaLedger.reserve(n)      ── deniega si se agota el presupuesto
        ├─ ProviderCache.get(key)      ── TTL por tipo de recurso
        ├─ FootballDataProvider.*      ── adaptador ApiFootballProvider
        │     (rate limiter → retry/backoff → circuit breaker)
        ├─ Normalización + detección de incompletos
        └─ Upsert idempotente por (provider, external_id)
```

Errores se clasifican (`ProviderUnavailable`, `QuotaExhausted`, `InvalidResponse`, `NotCovered`) y se registran en `sync_run`/`api_request_log`, no se silencian.

### 3.4 Errores HTTP

Formato único `application/problem+json` (RFC 9457) con `code` estable, sin trazas internas en producción.

## 4. services/analytics-engine

```
app/
├─ api/            Routers FastAPI (/health, /v1/models, /v1/evaluations, /v1/predict)
├─ domain/         Modelos estadísticos puros (numpy/scipy), sin I/O
├─ data/           Lectura point-in-time desde PostgreSQL (rol read-only)
├─ evaluation/     Backtesting walk-forward, métricas, calibración, baselines
├─ registry/       Versionado: hash de código + parámetros + dataset + semilla
└─ tests/
```

- **Lectura de datos:** consultas con `as_of` obligatorio (solo partidos con `kickoff_at < as_of` y estadísticas disponibles antes del corte) → control de data leakage por construcción.
- **Escritura:** el engine no escribe en tablas deportivas. Devuelve resultados a la API, que persiste `model_version`, `model_evaluation` y `prediction`. Así se mantiene un único dueño de escritura (la API/Prisma).
- **Modelos por fases:** descriptiva → Poisson → Dixon-Coles → Elo → regresión logística → Monte Carlo → ML experimental (XGBoost solo si supera baseline con evidencia).
- **Baselines obligatorios:** frecuencias históricas de la liga (local/empate/visitante) y modelo de probabilidades uniformes.
- **Datos insuficientes:** cada modelo declara tamaño mínimo de muestra; por debajo devuelve `status: "insufficient_data"`, nunca un número.

## 5. apps/web

- App Router; Server Components para lectura; `"use client"` solo en tablas interactivas, gráficas, filtros y formularios.
- TanStack Query para datos interactivos en cliente; los Server Components llaman a la API con la cookie reenviada.
- Proxy de mismo origen (`rewrites` de Next) `/api/*` → `apps/api`, de modo que la cookie es first-party y CORS queda cerrado.
- Rutas: `/` dashboard, `/partidos/[id]`, `/competiciones/[id]`, `/jugadores/[id]`, `/laboratorio`, `/admin/*`, `/login`.
- Fechas: se reciben en UTC ISO-8601 y se formatean con `Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota' })` en un único helper.

### 5.1 Sistema de diseño (resumen)

Tokens de la paleta del prompt como variables CSS + tema de Tailwind v4 (`@theme`). Tipografía Geist (sans y mono para cifras tabulares). Componentes base shadcn/ui copiados a `packages/ui` y ajustados; wrapper `<Chart>` sobre ECharts con tema propio y `aria` + tabla alternativa accesible. Motion solo para transiciones de entrada/estado, respetando `prefers-reduced-motion`. El detalle se define al inicio de la Fase 1.

Contraste calculado (WCAG 2.x) de la paleta del prompt:

| Color | sobre `#F5F7FA` | sobre `#FFFFFF` | Uso permitido como texto normal |
|---|---|---|---|
| `#102A43` texto | 13,64 | 14,64 | Sí |
| `#047857` marca | 5,11 | 5,48 | Sí |
| `#2563EB` secundario | 4,82 | 5,17 | Sí |
| `#DC2626` error | 4,50 | 4,83 | Sí (al límite sobre background) |
| `#64748B` muted | **4,43** | 4,76 | Solo sobre `#FFFFFF`, o texto grande |
| `#D97706` warning | **2,97** | **3,19** | **No.** Solo iconos/bordes/fondos; el texto de aviso usa un tono más oscuro derivado (p. ej. ámbar 700/800), a definir en Fase 1 |

## 6. Datos y estado

| Estado | Dónde |
|---|---|
| Datos deportivos, usuarios, modelos, auditoría | PostgreSQL |
| Respuestas crudas del proveedor (caché) | Redis con TTL por recurso |
| Contadores de cuota en curso | Redis (atómico) + consolidación diaria en PostgreSQL |
| Colas y jobs | Redis (BullMQ) |
| Sesiones | PostgreSQL (fuente de verdad) + caché Redis |
| Artefactos de modelos | Volumen `models/` + metadatos en PostgreSQL |
| Estado de UI (filtros) | URL search params |

## 7. Observabilidad

- `nestjs-pino` con `requestId` propagado a engine vía header `x-request-id`; logging JSON en Python con el mismo campo.
- Redacción automática de `authorization`, `cookie`, `x-apisports-key` (o el nombre real del header, por verificar).
- Health: `/health/live` y `/health/ready` (db, redis, engine) en api; `/health` en engine; healthchecks en Compose.

## 8. Testing

| Nivel | Herramienta | Ámbito |
|---|---|---|
| Unit TS | Vitest (web, packages y api — ADR-0011) | Dominio, casos de uso, componentes |
| Integración | Vitest + PostgreSQL/Redis en Docker | Repositorios Prisma, colas |
| Contract | Vitest + fixtures JSON sintéticos con la forma de la API real + validación Zod del adaptador | `ApiFootballProvider` |
| Resiliencia | Vitest con fallos simulados | Retry, circuit breaker, cuota, timeouts |
| Autorización | Vitest e2e (supertest) | Matriz rol × endpoint |
| Modelos | Pytest | Propiedades estadísticas, leakage, reproducibilidad |
| E2E | Playwright + axe | Flujos principales |

## 9. CI/CD (GitHub Actions)

Pipeline por PR: install (pnpm, caché) → lint → typecheck → test → build (Turborepo con caché) · job Python: ruff/pytest · servicios PostgreSQL/Redis para integración. Secretos solo en GitHub Secrets; ninguna llamada real al proveedor en CI.

## 10. Evolución a SaaS

Multi-tenant por `organization_id` (fila) desde el principio en datos de usuario (favoritos, configuración, experimentos). El catálogo deportivo es global. Facturación y planes se añadirán como contexto `billing` en Fase 8, sin tocar los demás.

## 11. Decisiones

Ver `docs/decisions/` (ADR-0001 a ADR-0011).
