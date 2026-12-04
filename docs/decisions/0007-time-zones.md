# ADR-0007 — UTC en almacenamiento, America/Bogota en la interfaz

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Decisión.** Columnas `timestamptz`, servidores en UTC, API serializa ISO-8601 con `Z`. La UI formatea con un único helper `Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota' })`. Filtros "por fecha" se interpretan como día calendario de Bogotá y se convierten a rango UTC en la API (`[00:00-05:00, 24:00-05:00)`). Configurable por usuario en el futuro SaaS.

**Consecuencias.** Un partido a las 23:00 de Bogotá aparece en el día correcto aunque en UTC sea el día siguiente; cubierto por tests.
