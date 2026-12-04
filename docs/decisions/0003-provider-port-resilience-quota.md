# ADR-0003 — Proveedor deportivo detrás de un puerto con pipeline de resiliencia y ledger de cuota

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** Plan gratuito con cuota diaria muy baja (100 ⚠ por verificar), posible migración a Pro u otro proveedor, y requisito de no inventar datos.

**Decisión.** Puerto `FootballDataProvider` con adaptador `ApiFootballProvider`. Toda llamada atraviesa: deduplicación single-flight → caché Redis → `QuotaLedger.reserve` → rate limiter → circuit breaker → retry con backoff y jitter → validación Zod. Las peticiones de usuario **no** llaman al proveedor: leen la BD y, si hace falta, encolan un job deduplicado. El ledger usa contador atómico en Redis y se reconcilia con el valor de cuota que informe el proveedor.

**Alternativas.** Llamadas on-demand desde la UI con caché (agota la cuota y expone latencia del proveedor); librería genérica de resiliencia (se evaluará `cockatiel` en Fase 3 frente a implementación propia pequeña).

**Consecuencias.** La UI muestra frescura (`lastSyncedAt`) en vez de datos "en vivo". **Bloqueo:** contrato real del proveedor sin verificar (Cloudflare bloqueó el acceso automatizado a la documentación).
