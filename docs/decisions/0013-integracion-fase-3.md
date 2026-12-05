# ADR-0013 — Integración con API-Football y sincronización (Fase 3)

**Estado:** Propuesta · **Fecha:** 2026-12-04 · **Reemplaza parcialmente:** ADR-0003 (almacén del ledger, orden del pipeline, librería de resiliencia)

## Contexto

La Fase 3 implementa el cliente del proveedor, el control de cuota, la sincronización incremental y el panel de consumo. ADR-0003 fijó el pipeline a grandes rasgos antes de verificar el contrato del proveedor y dejó abiertas la librería de resiliencia y el almacén del contador. Con el contrato ya verificado (`docs/API_INTEGRATION.md`) se concretan aquí.

## Decisiones

1. **Contador de cuota en PostgreSQL, no en Redis.** Tabla `quota_usage_daily` (una fila por proveedor y día UTC) con reserva atómica `INSERT … ON CONFLICT DO UPDATE … WHERE used + coste <= techo`. La cuota es un presupuesto con coste económico: debe sobrevivir a un reinicio o vaciado de Redis, y una escritura por petición al proveedor (≤100/día en Free) no pesa. El día de cuota es el día UTC; la hora de reinicio del proveedor no está documentada (❓) y la reconciliación corrige la diferencia.
2. **Prioridades.** `normal` (jobs programados) no puede consumir la reserva de seguridad (`API_FOOTBALL_QUOTA_RESERVE`, 15 por defecto); `high` (altas manuales desde la CLI) sí. La reconciliación con `/status` (coste 0) y con `x-ratelimit-requests-*` solo corrige hacia arriba y adopta el límite que informa el proveedor, para no subestimar nunca el gasto.
3. **Orden del pipeline por intento:** single-flight → caché Redis → circuit breaker → limitador por minuto → reserva de cuota → HTTP (10 s) → validación Zod. La cuota se reserva lo más tarde posible: un circuito abierto o una espera del limitador no deben gastar presupuesto. Cada reintento reserva de nuevo, porque el proveedor cuenta cada petición.
4. **Reintentos:** solo 429, 499, 5xx, timeout y error de red; 3 intentos en total con backoff exponencial y full jitter (1–8 s). Un `errors` no vacío (array u objeto) es un fallo aunque el HTTP sea 200 y no se reintenta. Todo intento, acierto de caché o rechazo local queda en `api_request_log`.
5. **Limitador por minuto en Redis, fail-closed.** Ventana fija; si Redis falla, no se llama al proveedor. Exceder el límite por minuto puede provocar un bloqueo del firewall del proveedor, peor que esperar. El ritmo baja automáticamente a `X-RateLimit-Limit × 0,8` cuando la cabecera llega. El límite por minuto del plan Free no está documentado (❓): 10 por defecto, configurable.
6. **Resiliencia con implementación propia** (single-flight, circuit breaker, backoff; ≈200 líneas con tests) en vez de `cockatiel`: el comportamiento necesario es pequeño y debe coordinarse con el ledger y el registro, que una librería genérica no conoce.
7. **Validación por elemento.** El adaptador valida cada elemento de una lista y devuelve los inválidos en `rejected`, para no perder una respuesta entera por un elemento fuera de contrato; la ejecución queda como `partial`. Las clasificaciones se validan completas (una fila mala rechaza la tabla: una clasificación incompleta sería engañosa). Los campos no verificados (subcampos de estadísticas de jugador, forma de `coach`) se guardan en crudo y no se interpretan.
8. **Sincronización con BullMQ** (`bullmq` 6.7.x, sobre el Redis existente). Una cola `fq-sync`, worker de concurrencia 1, jobs globales por tipo con cron UTC y sin reintentos de BullMQ (el cliente ya reintenta). Con concurrencia 1, la diferencia del contador antes y después es el gasto de cada ejecución. Resultado en `sync_run`: `succeeded`, `partial`, `failed` o `skipped_quota` (cuota agotada no es un fallo).
9. **Detalle post-partido** en lotes de 20 ids (`/fixtures?ids=`), como mucho 2 lotes por ejecución, buscando partidos terminados (`FT`, `AET`, `PEN`) de los últimos 3 días sin detalle: cubre el reintento a las 24 h si la fuente aún no lo tenía.
10. **`SYNC_ENABLED=false` por defecto.** La sincronización programada solo arranca con `SYNC_ENABLED=true` y una API key. La CLI (`pnpm --filter @footquant/api sync -- …`) permite seguir competiciones y lanzar sincronizaciones manuales sin activar el programador.
11. **Panel de consumo** en `/administracion`, servido por `GET /v1/admin/api-usage` con el permiso `admin:health:read`. Muestra solo cifras observadas (contador, registro de peticiones, ejecuciones).

## Alternativas descartadas

- **Contador en Redis (ADR-0003):** un vaciado o la política de expulsión de Redis perdería el gasto del día y permitiría exceder la cuota.
- **Reservar cuota antes del breaker y el limitador (orden de ADR-0003):** gastaría presupuesto en peticiones que nunca salen.
- **Limitador fail-open:** a diferencia del login (ADR-0012), aquí el riesgo de fallar abierto es un bloqueo del proveedor.
- **Un job por competición:** multiplica jobs y complica el cálculo de gasto por ejecución sin beneficio con 5–10 competiciones.

## Consecuencias

- Sin API key la integración queda inactiva y el panel lo indica; ningún test ni el CI llaman al proveedor real (fixtures `*.synthetic.json`).
- El estado del circuit breaker vive en memoria del proceso de la API y se reinicia con él.
- Queda pendiente del usuario: configurar `API_FOOTBALL_KEY`, elegir competiciones (`sync -- track`) y decidir Free frente a Pro tras comprobar las temporadas disponibles.
