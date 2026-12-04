# ADR-0009 — Explicaciones deterministas por plantillas detrás de AIProvider

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Decisión.** Puerto `AIProvider.explain(context)` con implementación inicial `TemplateExplanationProvider` (plantillas en español alimentadas solo con datos persistidos y su fuente). Un adaptador LLM futuro recibirá el mismo contexto, y su salida se validará: cualquier número que no aparezca en el contexto invalida la respuesta y se cae a la plantilla.

**Consecuencias.** Coste 0 en IA durante el MVP; el presupuesto de 20 USD queda para datos.
