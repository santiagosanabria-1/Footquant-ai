# ADR-0004 — Sesiones de servidor con cookie HttpOnly en lugar de JWT

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** Navegador como único cliente; necesidad de revocación inmediata (admin, cambios de rol); evitar tokens accesibles desde JS.

**Decisión.** Token opaco aleatorio en cookie `HttpOnly; Secure; SameSite=Lax`, hash SHA-256 en PostgreSQL (fuente de verdad) con caché Redis. Proxy de mismo origen (rewrites de Next) para que la cookie sea first-party. CSRF por doble envío + verificación de `Origin`. Hash de contraseñas argon2id.

**Alternativas.** JWT de acceso + refresh (revocación compleja, más superficie); Auth.js (acopla auth al frontend, mientras la autorización vive en la API); proveedor gestionado (coste y dependencia externa).

**Consecuencias.** Una consulta (cacheada) por petición para validar sesión. Clientes no-navegador futuros (API pública SaaS) usarán API keys por organización, ADR aparte.
