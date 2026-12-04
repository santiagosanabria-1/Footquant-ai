# ADR-0011 — Ajustes de implementación en la Fase 1

**Estado:** Aceptada · **Fecha:** 2026-12-04 · **Reemplaza parcialmente:** ADR-0005 (versión de Python), ADR-0010 (runner de tests de la API y puerto web)

## Contexto

Al generar el monorepo con las herramientas oficiales aparecieron hechos que no se conocían en la Fase 0.

## Decisiones

1. **NestJS 12 es ESM y usa Vitest y oxlint por defecto.** `apps/api` sigue el estándar del framework: `"type": "module"`, imports relativos con `.js`, tests con **Vitest** (no Jest) y lint con **oxlint** con reglas type-aware. Así queda un único runner de tests TS en todo el monorepo (Vitest). La regla hexagonal (el dominio no importa Nest/Prisma/infraestructura) se impone con `no-restricted-imports` en `.oxlintrc.json`.
2. **Se eliminó `@nestjs/observe`**, que el generador añade por defecto: envía telemetría a un SaaS externo, no forma parte del stack aprobado y traía claves de ejemplo en el código.
3. **Python 3.14** para el motor: las wheels de numpy, pandas, scipy, scikit-learn y xgboost para CPython 3.14 en Windows existen y se instalaron sin compilar. Se descarta el plan B de 3.13.
4. **`httpx2` en lugar de `httpx`** para el `TestClient` de FastAPI: Starlette 1.10 marca `httpx` como obsoleto.
5. **Puerto web 3100** (no 3000). Al iniciar Docker Desktop, un contenedor de otro proyecto del usuario (`cya-remotion`) publica `127.0.0.1:3000`. Puertos vigentes: web 3100, api 4000, engine 8000, PostgreSQL 5432, Redis 6379.
6. **Prisma 7 con driver adapter** (`@prisma/adapter-pg`), cliente generado en `apps/api/src/generated/prisma` (ESM, no versionado) y configuración en `prisma.config.ts`. Las migraciones usan el rol migrador (`MIGRATION_DATABASE_URL`); la app usa el rol `footquant_app` (`DATABASE_URL`).
7. **Restricciones que Prisma no modela** (CHECK e índices únicos parciales) viven en SQL dentro de las migraciones; CI comprueba que no hay drift (`prisma migrate diff --exit-code`).
8. **Validación de entrada con Zod también en NestJS**: Nest 12 admite esquemas Standard Schema; se reutiliza `@footquant/validation` en web y api en lugar de `class-validator`.

## Consecuencias

- `ARCHITECTURE.md §8` y `ENVIRONMENT_AUDIT.md` se actualizan con estos datos.
- Si el contenedor `cya-remotion` deja de usarse, la web puede volver a 3000 cambiando el script y `WEB_ORIGIN`.
