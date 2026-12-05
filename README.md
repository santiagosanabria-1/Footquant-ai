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

### Usuarios

No hay registro abierto. Crea tu usuario con el CLI (pide la contraseña sin mostrarla; mínimo 12 caracteres):

```bash
pnpm --filter @footquant/api user:create -- --email tu@correo.com --name "Tu nombre" --role owner
```

Roles: `owner`, `analyst`, `viewer`. `--update-existing` restablece la contraseña y el rol de un usuario existente y cierra sus sesiones.

### Datos deportivos (API-Football)

Pon tu clave en `.env` como `API_FOOTBALL_KEY` (nunca en el código ni en el chat). Variables relacionadas: `API_FOOTBALL_DAILY_LIMIT` (100), `API_FOOTBALL_QUOTA_RESERVE` (15), `API_FOOTBALL_REQUESTS_PER_MINUTE` (10) y `SYNC_ENABLED` (`false`: el programador no arranca). Detalle en `docs/API_INTEGRATION.md` y ADR-0013.

```bash
# Seguir una competición (id de liga del proveedor) y sincronizar a mano
pnpm --filter @footquant/api sync -- track --league <id>
pnpm --filter @footquant/api sync -- run competitions      # también: season-fixtures, day-fixtures,
                                                            # fixture-details, standings, quota-reconcile
```

El consumo de cuota, las peticiones de las últimas 24 h y las sincronizaciones recientes se ven en `/administracion`.

| Servicio | URL |
|---|---|
| Web | http://localhost:3100 (sistema de diseño en `/sistema-diseno`) |
| API | http://localhost:4000 — `/health/live`, `/health/ready`, Swagger en `/docs` (solo desarrollo) |
| Motor | http://localhost:8000/health |

## Verificación

```bash
pnpm turbo run lint typecheck test build
pnpm --filter @footquant/api test:e2e
pnpm --filter @footquant/web test:e2e      # Playwright: login, sesión, panel y accesibilidad (axe)
```

Los E2E web necesitan un usuario owner con las credenciales `E2E_USER_EMAIL` / `E2E_USER_PASSWORD` del `.env`:

```bash
FOOTQUANT_NEW_USER_PASSWORD="<valor de E2E_USER_PASSWORD>" \
  pnpm --filter @footquant/api user:create -- --email e2e-owner@footquant.test --name "Owner E2E" --role owner
```

En local Playwright usa Microsoft Edge instalado y reutiliza la API y la web si ya están arrancadas; si no, levanta las versiones compiladas (`pnpm build` antes). Con `QA_SCREENSHOTS_DIR=<carpeta>` también guarda capturas de desktop, tablet y mobile.

El login limita a 20 intentos por IP cada 15 min, también los correctos. Si varias ejecuciones seguidas devuelven "Demasiados intentos", vacía el contador local:

```bash
docker exec footquant-redis-1 sh -c 'redis-cli --scan --pattern "fq:login-attempts:*" | xargs -r redis-cli del'
```

CI (`.github/workflows/ci.yml`) ejecuta lo mismo con PostgreSQL y Redis efímeros, comprueba que el esquema no tiene drift y que el seed es idempotente, crea el usuario E2E y corre Playwright con Chromium.

## Estructura

```
apps/web                    Next.js (App Router)
apps/api                    NestJS hexagonal + Prisma
services/analytics-engine   FastAPI (Python)
packages/{ui,types,config,validation}
infrastructure/docker       Compose y scripts de inicialización
docs                        Documentación y ADRs
```
