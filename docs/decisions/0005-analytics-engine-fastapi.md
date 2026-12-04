# ADR-0005 — Motor estadístico como servicio FastAPI de solo lectura

**Estado:** Aceptada · **Fecha:** 2026-12-04

**Contexto.** El ecosistema estadístico (NumPy, SciPy, scikit-learn) es Python; se exige reproducibilidad y control de data leakage.

**Decisión.** Servicio FastAPI interno. Lee datasets con un rol PostgreSQL **solo lectura** y consultas point-in-time con `as_of` obligatorio. No escribe tablas: devuelve resultados a la API, que persiste versiones, evaluaciones y predicciones (único escritor). Cada versión de modelo registra hash de código, parámetros, hash del dataset y semilla. Baselines obligatorios en toda evaluación; `insufficient_data` por debajo del tamaño mínimo de muestra. Python: el intérprete instalado es 3.14.6; se usa 3.14 si las wheels de scipy/xgboost para Windows existen (comprobación en Fase 1), si no 3.13 en Docker y venv.

**Alternativas.** Estadística en TypeScript (ecosistema pobre); engine con escritura directa (dos escritores sobre el mismo esquema); pasar datos por la API en cada petición (costoso para backtesting).

**Consecuencias.** El engine depende del esquema de BD: se exponen **vistas** estables (`analytics.*`) como contrato, no las tablas.
