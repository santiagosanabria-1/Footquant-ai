# ADR-0010 — Herramientas de test y puertos locales

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Decisión.** Vitest en `apps/web` y `packages/*`; Jest en `apps/api` (tooling oficial de NestJS, metadatos de decoradores sin configuración extra); Playwright + axe para E2E; Pytest para el engine. Puertos: web 3000, api 4000, engine 8000, PostgreSQL 5432, Redis 6379 — todos libres el 2026-12-04 y configurables por entorno. PostgreSQL y Redis solo en Docker (no hay instalaciones nativas).

**Alternativas.** Vitest en todo el monorepo (requiere plugin SWC para decoradores en Nest).

**Consecuencias.** Dos runners TS; se unifican scripts (`test`, `test:integration`, `test:e2e`) vía Turborepo.
