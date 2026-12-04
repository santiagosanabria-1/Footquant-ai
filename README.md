# FootQuant AI

Plataforma de inteligencia estadística de fútbol (uso personal). No es una herramienta de apuestas: no recomienda importes, no arma parleys ni presenta resultados como garantizados.

Documentación: `docs/` (SRS, ARCHITECTURE, DATABASE, API_INTEGRATION, SECURITY, ROADMAP, DESIGN_SYSTEM, decisions/).

## Requisitos

- Node 24 y pnpm 10.34 (`corepack` o instalación existente)
- Docker Desktop en marcha (PostgreSQL 18 y Redis 8)
- Python 3.14 (`py -3.14` en Windows) para el motor estadístico

## Puesta en marcha

```bash
cp .env.example .env          # completar contraseñas y tokens (aleatorios, ≥32 caracteres para los tokens)
pnpm install
pnpm infra:up                 # PostgreSQL + Redis en 127.0.0.1
pnpm db:migrate               # migraciones con el rol migrador
pnpm db:seed                  # roles/permisos + datos SINTÉTICOS de demostración

# Motor estadístico (una vez)
cd services/analytics-engine
py -3.14 -m venv .venv
.venv/Scripts/python -m pip install -e ".[ml,dev]"
cd ../..

pnpm dev                      # web :3100, api :4000, engine :8000
```

| Servicio | URL |
|---|---|
| Web | http://localhost:3100 (sistema de diseño en `/sistema-diseno`) |
| API | http://localhost:4000 — `/health/live`, `/health/ready`, Swagger en `/docs` (solo desarrollo) |
| Motor | http://localhost:8000/health |

## Verificación

```bash
pnpm turbo run lint typecheck test build
pnpm --filter @footquant/api test:e2e
```

CI (`.github/workflows/ci.yml`) ejecuta lo mismo con PostgreSQL efímero, comprueba que el esquema no tiene drift y que el seed es idempotente.

## Estructura

```
apps/web                    Next.js (App Router)
apps/api                    NestJS hexagonal + Prisma
services/analytics-engine   FastAPI (Python)
packages/{ui,types,config,validation}
infrastructure/docker       Compose y scripts de inicialización
docs                        Documentación y ADRs
```
