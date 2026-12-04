# FootQuant AI — Roadmap

Cada fase termina con: lint, typecheck, tests, build (donde aplique), QA visual si hay UI, y **aprobación explícita del usuario** antes de empezar la siguiente.

| Fase | Objetivo | Entregables verificables | Bloqueos de entrada |
|---|---|---|---|
| **0** | Auditoría, documentación, arquitectura | `docs/*`, ADRs, `CLAUDE.md` | — (esta fase) |
| **1** | Monorepo, infraestructura, BD, sistema de diseño | pnpm + Turborepo; `apps/web`, `apps/api`, `services/analytics-engine` arrancando con `/health`; Docker Compose (PostgreSQL, Redis); schema Prisma + primera migración + seed sintético marcado; tokens de diseño y componentes base en `packages/ui`; CI (lint/typecheck/test/build) | Aprobación de arquitectura; Docker Desktop en marcha; carpeta definitiva del proyecto |
| **2** | Autenticación, navegación, dashboard | Login/logout con sesión HttpOnly, RBAC, CSRF; layout con sidebar colapsable y header; dashboard con datos sintéticos rotulados, skeletons, empty/error states; E2E de login | Fase 1 aprobada |
| **3** | Integración deportiva y sincronización | `FootballDataProvider` + `ApiFootballProvider`; caché, dedupe, rate limit, retry/backoff, circuit breaker, ledger de cuota; jobs BullMQ incrementales; cobertura por competición; contract tests; panel de consumo de API | **Documentación oficial verificada**; API key del usuario; decisión Free vs Pro |
| **4** | Match Center, League, Player Intelligence | Vistas con datos reales, tablas TanStack, gráficas ECharts accesibles, estados de "no disponible en la fuente" | Fase 3 con datos sincronizados |
| **5** | Motor estadístico y Model Lab | Descriptiva, Poisson, Dixon-Coles, Elo, regresión logística; registro de versiones; UI de Model Lab; plantillas de explicación | Fase 4 |
| **6** | Validación histórica y calibración | Backtesting walk-forward, Brier/Log Loss/MAE/RMSE vs baselines, curvas de calibración, incertidumbre; Monte Carlo de investigación; XGBoost solo si un experimento lo justifica | Volumen histórico suficiente (depende del plan del proveedor) |
| **7** | Administración, seguridad, optimización | Admin Center completo, auditoría, revisión OWASP, pruebas de autorización, performance (LCP, p95 API), accesibilidad AA verificada | — |
| **8** | Despliegue y preparación comercial | Imágenes de producción, configuración por entorno, backups, runbooks; **verificación legal de licencias de datos** antes de cualquier acceso comercial; modelo de organizaciones listo (sin facturación) | Revisión de términos de API-Sports |

## Hitos de decisión del usuario

1. Aprobar esta arquitectura (fin de Fase 0).
2. Elegir carpeta definitiva del repositorio y repositorio remoto en GitHub.
3. Elegir competiciones a seguir (5-10) para el presupuesto de cuota.
4. Plan Free vs Pro de API-Football tras verificar restricciones reales (Fase 3).
5. Activación opcional de un LLM real tras la Fase 5.
