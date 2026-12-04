# ADR-0002 — Arquitectura hexagonal por contextos en NestJS

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** Hay que poder cambiar proveedor deportivo, motor estadístico y proveedor de IA sin tocar la lógica de negocio, y testear el dominio sin infraestructura.

**Decisión.** Módulos por contexto (`identity`, `football`, `ingestion`, `analytics`, `explanations`, `administration`), cada uno con `domain/` (TS puro), `application/` (casos de uso + puertos) e `infrastructure/` (controladores, Prisma, clientes HTTP, processors BullMQ). Dependencias solo hacia dentro, impuestas con reglas ESLint de import. Puertos inyectados con tokens de Nest.

**Alternativas.** Capas clásicas controller/service/repository (más simple pero acopla Prisma al negocio); CQRS/event sourcing (sobredimensionado para el alcance).

**Consecuencias.** Algo más de código por caso de uso (mapeadores dominio↔persistencia). Se evita crear puertos sin un segundo adaptador o necesidad de test real: CRUD trivial de administración puede usar el repositorio directamente desde el caso de uso.
