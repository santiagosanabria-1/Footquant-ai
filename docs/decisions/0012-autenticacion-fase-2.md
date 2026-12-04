# ADR-0012 — Autenticación, autorización y shell de la Fase 2

**Estado:** Propuesta · **Fecha:** 2026-12-04 · **Desarrolla:** ADR-0004 (sesiones de servidor), ADR-0010 (herramientas de test)

## Contexto

La Fase 2 implementa el login, el RBAC, el CSRF, la navegación y el panel. Varias decisiones de detalle no estaban fijadas en ADR-0004 ni en `SECURITY.md`.

## Decisiones

1. **Contexto `identity` hexagonal.** El dominio (`permissions`, `session-policy`, `password-policy`) es TS puro y es la única fuente de permisos y roles del sistema: el seed los importa en vez de duplicarlos.
2. **Sesiones.** Token opaco de 256 bits (base64url); en BD solo su SHA-256. Inactividad 12 h, caducidad absoluta 7 días, `last_seen_at` actualizado como mucho cada 5 min. Al iniciar sesión se revoca la sesión previa del mismo navegador. Cookie `fq_session` en desarrollo y `__Host-fq_session` en producción. No hay caché Redis de sesiones: una lectura indexada por petición basta para un usuario. Se reconsidera si p95 lo exige (Fase 7).
3. **Guards globales en este orden: `CsrfGuard` → `AccessGuard`.** CSRF de doble envío (`fq_csrf` no HttpOnly + cabecera `x-csrf-token`, comparación en tiempo constante) más `Origin == WEB_ORIGIN` en todo método no seguro, también en rutas públicas como el login. `AccessGuard` es deny-by-default: un handler sin `@Public`, `@Authenticated` o `@RequirePermissions` responde 403.
4. **Bloqueo de login.** Por cuenta en PostgreSQL: 5 fallos → 15 min, duplicando en cada fallo hasta 24 h. Por IP en Redis: ventana fija de 20 intentos en 15 min. Si Redis falla, el limitador por IP deja pasar el intento (fail-open) y registra un warning: el bloqueo por cuenta sigue protegiendo y un fallo de Redis no impide entrar. Cuando el usuario no existe se verifica un hash ficticio para igualar tiempos.
5. **Altas por CLI** (`pnpm --filter @footquant/api user:create`). El registro abierto sigue deshabilitado. La contraseña se pide por TTY oculto o por `FOOTQUANT_NEW_USER_PASSWORD`, nunca como argumento. `--update-existing` restablece credenciales y revoca las sesiones abiertas. El CLI compone sus dependencias a mano porque `tsx` no emite metadatos de decoradores.
6. **`TRUST_PROXY`** (por defecto `loopback`) controla `trust proxy` de Express, del que depende la IP usada por el limitador y la auditoría.
7. **Web.** El navegador habla solo con su propio origen: Next reescribe `/api/*` a la API. `proxy.ts` (el sustituto de `middleware` en Next 16) solo comprueba que exista la cookie y redirige a `/login?next=`; la validación real la hace la API en cada petición. El destino de `next` se sanea (`safeNextPath`) contra redirecciones abiertas.
8. **E2E con Playwright.** En local se usa el canal `msedge` (Edge instalado, sin descargar navegadores); en CI, Chromium de Playwright. Las comprobaciones de accesibilidad usan axe con WCAG 2.1 A/AA. El usuario E2E se crea con el CLI y sus credenciales salen de `E2E_USER_EMAIL` y `E2E_USER_PASSWORD`.

## Alternativas descartadas

- **Throttler global (`@nestjs/throttler`) ya en esta fase**: se aplaza a la Fase 7. El único endpoint público con coste es el login, que ya tiene su limitador.
- **Limitador fail-closed**: con Redis caído nadie podría iniciar sesión, aunque el bloqueo por cuenta ya cubre la fuerza bruta.
- **Validar la sesión en `proxy.ts`**: añadiría una llamada a la API en cada navegación sin ganar seguridad, porque la API valida igualmente.

## Consecuencias

- El límite por IP cuenta todos los intentos, también los correctos. Varias ejecuciones seguidas de los E2E en local pueden agotarlo (429 "Demasiados intentos"). El README explica cómo vaciar la clave.
- La cabecera CSP con nonces y el resto de cabeceras de `SECURITY.md §5` quedan para la Fase 7.
