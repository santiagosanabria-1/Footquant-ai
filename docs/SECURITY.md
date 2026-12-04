# FootQuant AI — Seguridad

Referencia: OWASP ASVS 4/5 nivel 2 y OWASP Top 10. Estado: **pendiente de aprobación**.

## 1. Autenticación

- **Sesiones de servidor opacas** (no JWT en el navegador): token aleatorio de 256 bits; en BD se guarda solo su SHA-256. Revocables individualmente. Ver ADR-0004.
- Cookie `__Host-fq_session`: `HttpOnly`, `Secure` (en producción), `SameSite=Lax`, `Path=/`, sin `Domain`. En desarrollo HTTP local se usa nombre sin prefijo `__Host-` (requisito del prefijo).
- Contraseñas: **argon2id** (parámetros OWASP: m=19 MiB, t=2, p=1 como mínimo), longitud 12-128, comprobación contra lista de contraseñas comunes.
- Expiración: inactividad 12 h, absoluta 7 días; rotación del token al iniciar sesión y al cambiar privilegios.
- Bloqueo progresivo tras intentos fallidos (por cuenta y por IP), mensajes de error genéricos. Detalle en ADR-0012.
- Registro abierto deshabilitado: los usuarios se crean con el CLI `user:create` (la contraseña nunca va como argumento); invitaciones en la Fase 7.
- Restablecer credenciales con el CLI (`--update-existing`) revoca todas las sesiones abiertas del usuario.

## 2. Autorización

- RBAC por organización: `role → permission`. Guard de NestJS que exige permiso explícito por handler (deny by default).
- Toda consulta de datos de usuario se filtra por `organization_id` en el repositorio (no en el controlador).
- Tests de matriz rol × endpoint en CI.

## 3. CSRF

Al usar cookies: `SameSite=Lax` + token CSRF de doble envío (cookie no HttpOnly + header `x-csrf-token`) en métodos no seguros + verificación de `Origin`/`Sec-Fetch-Site`. Los `GET` nunca tienen efectos.

## 4. Validación y salida

- Zod en todos los bordes de entrada (body, query, params) y en las respuestas del proveedor externo.
- Prisma con consultas parametrizadas; `$queryRaw` solo con plantillas etiquetadas, nunca `$queryRawUnsafe` con input.
- React escapa por defecto; prohibido `dangerouslySetInnerHTML` salvo contenido sanitizado y revisado.
- Errores `problem+json` sin stack traces ni detalles internos en producción.

## 5. Cabeceras y transporte

- *(Fase 7)* CSP estricta con nonces (Next), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'`, HSTS en producción.
- CORS: la API solo acepta el origen de `apps/web` configurado; en desarrollo se usa proxy de mismo origen, así que CORS queda cerrado.

## 6. Rate limiting

- Login (Fase 2): ventana fija en Redis de 20 intentos por IP cada 15 min, fail-open si Redis no responde (ADR-0012).
- *(Fase 7)* `@nestjs/throttler` con almacenamiento Redis, global por IP.
- Independiente del limitador de salida hacia el proveedor (ver `API_INTEGRATION.md`).

## 7. Secretos

- Solo variables de entorno; `.env` en `.gitignore`; `.env.example` con valores vacíos/ficticios.
- Validación de entorno al arranque (Zod) — el proceso no arranca si falta un secreto.
- La API key del proveedor solo existe en `apps/api`; nunca en `NEXT_PUBLIC_*`.
- Redacción en logs: `authorization`, `cookie`, `set-cookie`, header de API key, `password*`.
- Escaneo de secretos en CI (p. ej. gitleaks; decisión en Fase 1) y hooks locales ya existentes del usuario.
- Engine ↔ API: token de servicio compartido por entorno, rotatable; el engine no se publica fuera de la red de Docker.

## 8. Base de datos

- Roles separados (migrador, app, analytics read-only). `audit_log` solo inserción para la app.
- Backups cifrados en Fase 8.

## 9. Dependencias y cadena de suministro

- Lockfile obligatorio (`pnpm-lock.yaml`), `pnpm audit` y `pip-audit` en CI; Dependabot/Renovate (Fase 1).
- Versiones fijadas; no se usan releases candidatas en runtime (ver ADR-0006).
- `onlyBuiltDependencies` de pnpm para controlar scripts de instalación.

## 10. Auditoría

Se registran en `audit_log`: login/logout/fallos, cambios de rol, invitaciones, cambios de configuración, ejecuciones manuales de sync, creación/promoción de versiones de modelo.

## 11. Datos y cumplimiento

- Datos personales mínimos (email, nombre). Los datos de jugadores son públicos deportivos de la fuente.
- **Antes de cualquier acceso comercial**: verificar términos de API-Sports sobre redistribución y uso comercial; sin esa verificación el producto permanece de uso personal.
- Avisos en UI: las estimaciones son estadísticas, no garantías; la plataforma no ofrece recomendaciones de apuesta.

## 12. LLM (futuro)

- Interfaz `AIProvider`; sin envío de datos personales al LLM; prompts con datos verificados y su fuente; salida validada (sin cifras que no estén en el contexto).
