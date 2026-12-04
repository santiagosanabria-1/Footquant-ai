# ADR-0006 — Política de versiones: estables y compatibles, sin RC

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** Consulta a npm el 2026-12-04: `typescript@latest` = 7.0.2 pero `typescript-eslint@8.74.0` exige `typescript <6.1.0`; `prisma@latest` apunta a `8.0.0-rc.40` (release candidate).

**Decisión.** Node 24 LTS; TypeScript **6.0.3**; Prisma **7.10.1**; Next 16.5.x; React 19.3.x; NestJS 12.x; Tailwind 4.3.x; Zod 4.x; TanStack Query 5.x y Table 9.x; ECharts 6.x con wrapper propio (sin `echarts-for-react`); `motion` 15.x (nombre actual de Framer Motion). Versiones exactas en lockfile; actualizaciones por PR con Renovate/Dependabot. Ninguna RC/beta en runtime.

**Consecuencias.** Revisar migración a TS 7 cuando typescript-eslint la soporte; a Prisma 8 cuando sea estable.
