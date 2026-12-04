# ADR-0008 — Procedencia y tipo de dato obligatorios

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Decisión.** Toda fila deportiva lleva `provider`, `external_id`, `fetched_at` e `is_synthetic`. Toda cifra derivada lleva `data_kind ∈ {observed, estimate, simulation, synthetic}`; las estimaciones referencian `model_version` y una `model_evaluation`. La UI rotula visualmente cada tipo (etiqueta + estilo) y muestra "Datos insuficientes" o "No disponible en la fuente" en lugar de valores. Los seeds y fixtures de test son sintéticos y rotulados.

**Consecuencias.** Sin porcentajes arbitrarios: si no hay evaluación persistida, no se muestra probabilidad.
