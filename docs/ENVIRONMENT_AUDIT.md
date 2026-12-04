# Auditoría del entorno — Fase 0

Fecha: 2026-12-04 · Sistema: Windows 11 Home 10.0.26200 · Editor: Visual Studio Code (instalado)

## 1. Directorio actual

Vacío (proyecto greenfield). No hay repositorio Git, `package.json`, lockfile ni código previo. No hay convenciones heredadas que respetar.

## 2. Herramientas instaladas (verificadas con `--version`)

| Herramienta | Versión | Estado | Observación |
|---|---|---|---|
| Node.js | 24.18.0 (vía nvm4w) | OK | LTS. Cumple `next` (>=20.9) y `prisma` (^22.18 \|\| ^24.11). |
| npm | 11.16.0 | OK | Solo para consultas; el gestor del monorepo es pnpm. |
| pnpm | 10.34.7 (instalación global vía npm) | OK | Se fijará con `packageManager` en `package.json` raíz. |
| corepack | presente | OK | No se activará sin autorización (modifica shims globales). |
| Python | 3.14.6 vía `py` launcher | OK con matices | `python` apunta al alias de Microsoft Store (no instalado). Usar siempre `py -3.14` o el intérprete del venv. |
| Git | 2.55.0.windows.3 | OK | — |
| Docker | 29.6.2 / Compose v5.3.1 | **Daemon detenido** | `docker ps` falla: Docker Desktop no está en ejecución. Debe iniciarlo el usuario antes de la Fase 1. |

## 3. Puertos y servicios

Puertos comprobados: 3000, 3001, 4000, 5000, 5173, 5432, 6379, 8000, 8080, 9000, 11434.
**Ninguno está en escucha.** No hay servicios Windows de PostgreSQL ni Redis instalados. No hay contenedores (daemon detenido).

Asignación propuesta (sin conflictos hoy):

| Servicio | Puerto host |
|---|---|
| apps/web (Next.js) | **3100** (3000 lo ocupa el contenedor `cya-remotion` de otro proyecto cuando Docker está activo; ADR-0011) |
| apps/api (NestJS) | 4000 |
| services/analytics-engine (FastAPI) | 8000 |
| PostgreSQL (Docker) | 5432 |
| Redis (Docker) | 6379 |

Todos configurables por variables de entorno para evitar conflictos futuros.

## 4. Versiones estables publicadas (consultadas en npm y PyPI el 2026-12-04)

### JavaScript / TypeScript

| Paquete | Última publicada | Decisión | Motivo |
|---|---|---|---|
| next | 16.5.0 | 16.5.x | Estable. |
| react | 19.3.1 | 19.3.x | Requerida por Next 16. |
| typescript | 7.0.2 | **6.0.x** | `typescript-eslint` 8.74.0 declara peer `typescript >=4.8.4 <6.1.0`. TS 7 rompería el lint. Ver ADR-0006. |
| tailwindcss | 4.3.5 | 4.3.x | — |
| shadcn (CLI) | 4.24.1 | uso puntual vía `pnpm dlx` | Copia componentes al repo; no es dependencia de runtime. |
| @tanstack/react-query | 5.108.4 | 5.x | — |
| @tanstack/react-table | 9.3.1 | 9.x | Verificar guía de migración v8→v9 antes de usar (Fase 2). |
| echarts | 6.1.0 | 6.x con wrapper propio | Se evita `echarts-for-react` (dependencia extra innecesaria). |
| motion (antes framer-motion) | 15.0.0 | `motion` | Mismo proyecto renombrado; `framer-motion` sigue publicándose con la misma versión. |
| lucide-react | 1.87.0 | 1.x | — |
| zod | 4.6.7 | 4.x | Compartido en `packages/validation`. |
| @nestjs/core | 12.6.3 | 12.x | — |
| @nestjs/swagger | 12.1.3 | 12.x | — |
| @nestjs/throttler | 6.8.0 | 6.x | Rate limiting. |
| prisma / @prisma/client | dist-tag `latest` = **8.0.0-rc.40** | **7.10.x** | El tag `latest` apunta a una release candidate; se fija la última estable 7.10.1. Ver ADR-0006. |
| bullmq | 6.7.12 | 6.x | — |
| ioredis | 6.1.1 | 6.x | — |
| turbo | 2.11.13 | 2.x | — |
| geist | 1.9.2 | vía `next/font` | Verificar en Fase 1 si `next/font/google` ofrece Geist o se usa el paquete `geist`. |
| pino / nestjs-pino | 10.4.0 / 5.3.2 | sí | Logs estructurados JSON. |
| argon2 | 0.45.2 | sí | Hashing argon2id. Requiere binarios precompilados para Windows (verificar en Fase 2). |
| vitest | 5.1.2 | web y packages | — |
| jest | 30.5.2 | **No se usa** | NestJS 12 genera proyectos con Vitest (ADR-0011). |
| @playwright/test | 1.65.2 | E2E | Descarga navegadores en la carpeta de usuario: pedir autorización. |
| eslint | 10.16.0 | 10.x | — |

### Python (analytics-engine)

| Paquete | Versión | requires_python |
|---|---|---|
| fastapi | 0.165.1 | >=3.11 |
| uvicorn | 0.55.0 | >=3.11 |
| pydantic | 2.14.4 | >=3.10 |
| numpy | 2.5.5 | >=3.12 |
| pandas | 3.1.2 | >=3.11 |
| scipy | 1.18.1 | >=3.12 |
| scikit-learn | 1.9.1 | >=3.11 |
| xgboost | 3.4.1 | >=3.12 (solo cuando exista justificación experimental) |
| pytest | 9.2.0 | >=3.10 |

Todas son compatibles con Python 3.14. **Verificado en la Fase 1**: las wheels para Windows/CPython 3.14 de numpy, pandas, scipy, scikit-learn y xgboost se instalan sin compilar (ADR-0011).

## 5. Bloqueos y riesgos detectados

1. **Documentación de API-Football inaccesible de forma automatizada.** `api-football.com/documentation-v3` y `api-sports.io/documentation/football/v3` responden 403 con verificación anti-bots de Cloudflare. No se ha sorteado. Todo endpoint queda marcado como *pendiente de verificación* en `API_INTEGRATION.md` hasta que el usuario aporte la documentación (texto exportado o captura) o se verifique con su API key.
2. **Docker Desktop detenido.** Bloquea PostgreSQL/Redis locales en la Fase 1.
3. **Plan gratuito de API-Football posiblemente limitado en temporadas.** Recuerdo (no verificado) que el plan Free restringe las temporadas consultables. Si se confirma, la temporada en curso requeriría el plan Pro. Ver `API_INTEGRATION.md §6`.
4. **Derechos de redistribución de datos** no verificados: bloquean cualquier apertura comercial (Fase 8), no el uso personal.
5. **TypeScript 7 y Prisma 8** publicados pero no adoptables todavía (ver tabla).

## 6. Acciones que requieren autorización del usuario

- Iniciar Docker Desktop.
- `corepack enable` (si se quiere que pnpm se gestione por corepack) — opcional.
- Descarga de navegadores de Playwright (Fase 2).
- Crear la API key de API-Sports y guardarla solo en `.env` local.

## 7. Actualización Fase 1 (2026-12-04)

- Docker Desktop en marcha (29.6.2). Contenedores de otros proyectos detectados: `cya-remotion` (127.0.0.1:3000, 9100), `cya-agent` (8787), `cya-n8n` (5678), `cya-postgres` (5435), `sebas-barber-db-1` (5441). Ninguno choca con FootQuant salvo el 3000, resuelto moviendo la web al 3100.
- Contenedores de FootQuant: `footquant-postgres-1` (127.0.0.1:5432) y `footquant-redis-1` (127.0.0.1:6379), solo en loopback.
- NestJS 12 resultó ser ESM con Vitest y oxlint por defecto; Prisma 7 requiere driver adapter y `prisma.config.ts` (ADR-0011).
