# ADR-0001 — Monorepo con pnpm workspaces y Turborepo

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** Web, API y paquetes compartidos (tipos, validación, UI, config) deben evolucionar juntos con contratos sincronizados. El stack lo exige el prompt maestro.

**Decisión.** Monorepo pnpm (10.34.x fijado en `packageManager`) + Turborepo 2.x para orquestar `lint`, `typecheck`, `test`, `build` con caché. El servicio Python vive en `services/analytics-engine` con su propio `pyproject.toml` y venv; Turborepo solo lo invoca mediante un `package.json` envoltorio con scripts.

**Alternativas.** Nx (más potente, más complejo); repos separados (contratos desincronizados).

**Consecuencias.** Un solo lockfile JS. El engine no comparte tipos TS: su contrato se fija en OpenAPI y contract tests.
