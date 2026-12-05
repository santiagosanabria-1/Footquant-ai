# FootQuant AI — Reglas permanentes del proyecto

Plataforma de inteligencia estadística de fútbol. Uso personal hoy, SaaS mañana. Documentación fuente: `docs/` (SRS, ARCHITECTURE, DATABASE, API_INTEGRATION, SECURITY, ROADMAP, ENVIRONMENT_AUDIT, decisions/).

## Producto: líneas rojas

- Solo fútbol. UI en español (es-CO). Fechas mostradas en America/Bogota; almacenadas en UTC.
- **Nunca** implementar: apuestas automáticas, recomendaciones de importes/stake, selección automática de parleys, integración transaccional con casas de apuestas.
- **Nunca** presentar resultados como garantizados ni mostrar porcentajes sin una `model_evaluation` persistida que los respalde.
- **Nunca** inventar datos deportivos. Si la fuente no tiene el dato: estado "No disponible en la fuente". Si la muestra es pequeña: "Datos insuficientes".
- Datos sintéticos siempre con `is_synthetic = true` / `_synthetic: true` y rotulados en la UI.
- Toda cifra lleva su tipo: observado, estimación, simulación o sintético (ADR-0008).

## Proceso

- Trabajar por fases (`docs/ROADMAP.md`). No empezar una fase sin aprobación explícita del usuario de la anterior.
- Una funcionalidad no está terminada sin: implementación, tests de su nivel, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` en verde y, si es UI, QA visual desktop/tablet/mobile.
- Cambios de arquitectura → ADR nuevo en `docs/decisions/` (no editar ADRs aceptados).
- No instalar dependencias globales ni cambiar configuración del sistema sin autorización.
- Antes de añadir una dependencia: justificar su coste; verificar versión estable y compatibilidad (ADR-0006: sin RC/beta; TypeScript 6.0.x por compatibilidad con typescript-eslint; Prisma 7.10.x).

## Arquitectura (resumen; detalle en `docs/ARCHITECTURE.md`)

- Monorepo pnpm + Turborepo: `apps/web`, `apps/api`, `services/analytics-engine`, `packages/{ui,types,config,validation}`, `infrastructure`, `docs`.
- `apps/api` hexagonal: `modules/<contexto>/{domain,application,infrastructure}`. `domain` es TS puro: prohibido importar Nest, Prisma, HTTP o Redis.
- El navegador nunca llama a API-Football ni al engine. La API key del proveedor solo existe en `apps/api`.
- Las peticiones de usuario leen la BD; nunca consumen cuota del proveedor directamente (encolan jobs deduplicados).
- El engine Python lee con rol solo-lectura y `as_of` obligatorio; solo la API escribe en la BD.
- Validación con Zod en todos los bordes (incluidas las respuestas del proveedor).

## Integración con API-Football

- **No inventar endpoints, parámetros, headers ni campos.** El contrato quedó verificado el 2026-12-04 contra la documentación oficial y su OpenAPI 3.9.3 (marcado ✅ en `docs/API_INTEGRATION.md`); lo marcado ❓ no está documentado y se trata de forma defensiva. Cualquier campo nuevo se verifica antes de usarlo. La documentación está tras Cloudflare: las herramientas automatizadas no la leen; sí el navegador del usuario (Claude in Chrome).
- Respetar el presupuesto de cuota (reserva de seguridad incluida). Ningún test ni CI llama al proveedor real.

## Código

- TypeScript `strict` + `noUncheckedIndexedAccess`. Sin `any` injustificado.
- Errores HTTP en `application/problem+json`; nunca silenciar excepciones ni devolver datos falsos.
- Logs estructurados (pino / logging JSON) con `requestId`; nunca registrar secretos, cookies ni la API key.
- Next.js: Server Components por defecto; `"use client"` solo con interacción.
- UI: paleta y tipografía del sistema de diseño (`packages/ui`); sin gradientes gratuitos, glassmorphism, emojis decorativos ni tarjetas gigantes. WCAG AA, `prefers-reduced-motion`.

## Seguridad

- Secretos solo en `.env` (ignorado); mantener `.env.example` sin valores reales.
- Sesiones opacas en cookie HttpOnly, argon2id, RBAC deny-by-default, CSRF de doble envío (ADR-0004, `docs/SECURITY.md`).

## Entorno local (Windows 11)

- Node 24 (nvm4w), pnpm 10.34.x, Git 2.55, Docker Desktop (debe estar en marcha para PostgreSQL/Redis).
- Python: usar `py -3.14` (el alias `python` apunta a la Microsoft Store y no funciona) o el venv del engine.
- Puertos: web **3100** (3000 lo ocupa otro proyecto; ADR-0011), api 4000, engine 8000, PostgreSQL 5432, Redis 6379.
- Comandos: `pnpm infra:up`, `pnpm db:migrate`, `pnpm db:seed`, `pnpm dev`; verificación: `pnpm turbo run lint typecheck test build` + `pnpm --filter @footquant/api test:e2e`. Detalle en `README.md`.
