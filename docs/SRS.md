# FootQuant AI — Especificación de requerimientos (SRS)

Versión 0.1 · Fase 0 · Estado: **borrador pendiente de aprobación**

## 1. Propósito y alcance

FootQuant AI es una plataforma de inteligencia estadística **exclusivamente de fútbol**, con cobertura internacional e interfaz en español. Arranca como herramienta personal y se diseña para evolucionar a SaaS multi-organización.

### 1.1 Fuera de alcance (prohibido por diseño)

- Apuestas automáticas, integración transaccional con casas de apuestas.
- Recomendaciones de importes o de stake.
- Selección automatizada de parleys/combinadas.
- Presentar cualquier resultado como garantizado.
- Facturación (se prepara el modelo de organizaciones, no el cobro).

### 1.2 Definiciones

| Término | Definición |
|---|---|
| Dato observado | Valor recibido de una fuente verificable (API-Football), con `source` y `fetched_at`. |
| Estimación | Salida de un modelo estadístico versionado, con su versión y métricas de evaluación. |
| Simulación | Resultado de Monte Carlo u otro proceso estocástico, con semilla y nº de iteraciones. |
| Dato sintético | Dato inventado para demo/tests. Siempre marcado `is_synthetic = true` y rotulado en UI. |
| Datos insuficientes | Estado explícito cuando no hay muestra mínima para calcular una métrica o modelo. |

## 2. Actores

- **Owner** (usuario personal inicial): todo el acceso.
- **Analyst**: consulta y Model Lab.
- **Viewer**: solo lectura.
- **Admin de organización**: usuarios, roles, configuración (futuro SaaS).
- **Sistema**: jobs de sincronización y entrenamiento.

## 3. Requerimientos funcionales

Prioridad: **M** (must, MVP) · **S** (should) · **C** (could).

### RF-DASH — Dashboard
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-DASH-01 | Listar partidos del día en hora America/Bogota. | M |
| RF-DASH-02 | Resultados recientes y próximos encuentros. | M |
| RF-DASH-03 | Filtros por fecha, país y competición (estado en URL). | M |
| RF-DASH-04 | Buscador global (equipos, jugadores, competiciones) sobre datos locales; nunca dispara llamadas al proveedor por pulsación. | M |
| RF-DASH-05 | Equipos favoritos por usuario. | S |
| RF-DASH-06 | Indicador de estado de actualización (último sync, frescura por competición). | M |

### RF-MATCH — Match Center
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-MATCH-01 | Ficha del encuentro (equipos, sede, árbitro, estado, marcador). | M |
| RF-MATCH-02 | Comparación de equipos: goles, córners, tarjetas, remates, posesión (observados). | M |
| RF-MATCH-03 | Rendimiento histórico y enfrentamientos directos. | M |
| RF-MATCH-04 | Alineaciones y lesiones cuando la fuente las provea; si no, estado "no disponible en la fuente". | M |
| RF-MATCH-05 | Visualizaciones comparativas (ECharts). | M |
| RF-MATCH-06 | Estimaciones de modelo con versión, incertidumbre y métricas; separadas visualmente de los datos observados. | S (Fase 5) |

### RF-LEAGUE — League Intelligence
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-LEAGUE-01 | Clasificación actual y por jornada (snapshots). | M |
| RF-LEAGUE-02 | Evolución histórica de posiciones/puntos. | S |
| RF-LEAGUE-03 | Distribución de goles y estadísticas agregadas. | M |
| RF-LEAGUE-04 | Comparación de equipos de la competición. | S |
| RF-LEAGUE-05 | Indicador de cobertura y calidad de datos por competición/temporada. | M |

### RF-PLAYER — Player Intelligence
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-PLAYER-01 | Perfil deportivo (club, posición, edad, nacionalidad). | M |
| RF-PLAYER-02 | Minutos, goles, asistencias, remates por temporada y partido. | M |
| RF-PLAYER-03 | Rendimiento histórico y gráficas comparativas entre jugadores. | S |

### RF-LAB — Model Lab
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-LAB-01 | Ejecutar experimentos con modelos registrados (Poisson, Dixon-Coles, Elo, regresión logística, ML experimental). | M (Fase 5) |
| RF-LAB-02 | Backtesting cronológico con corte temporal estricto (walk-forward). | M |
| RF-LAB-03 | Métricas: Brier, Log Loss, MAE, RMSE, curvas de calibración; siempre frente a baselines. | M |
| RF-LAB-04 | Incertidumbre (intervalos/bootstrap) visible. | S |
| RF-LAB-05 | Historial de versiones reproducible (código, parámetros, dataset hash, semilla). | M |
| RF-LAB-06 | Simulaciones Monte Carlo etiquetadas como investigación. | S |

### RF-ADMIN — Administration Center
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-ADMIN-01 | Gestión de usuarios y asignación de roles. | M (Fase 7) |
| RF-ADMIN-02 | Estado de servicios (health de api, engine, db, redis, colas). | M |
| RF-ADMIN-03 | Consumo de API: diario, por endpoint, presupuesto restante. | M (Fase 3) |
| RF-ADMIN-04 | Gestión de sincronizaciones: lanzar, pausar, ver historial y errores. | M |
| RF-ADMIN-05 | Auditoría de acciones sensibles. | M |
| RF-ADMIN-06 | Configuración (competiciones seguidas, TTL de caché, presupuesto diario). | M |

### RF-AUTH — Identidad
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-AUTH-01 | Registro restringido (invitación/seed del owner) e inicio de sesión. | M |
| RF-AUTH-02 | Cierre de sesión y revocación de sesiones. | M |
| RF-AUTH-03 | Autorización RBAC por organización. | M |
| RF-AUTH-04 | Bloqueo progresivo ante intentos fallidos. | M |

### RF-SYNC — Integración deportiva
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-SYNC-01 | Interfaz `FootballDataProvider` independiente del proveedor. | M |
| RF-SYNC-02 | Sincronización incremental programada por competición seguida. | M |
| RF-SYNC-03 | Caché configurable, deduplicación, rate limiting, reintentos con backoff, circuit breaker. | M |
| RF-SYNC-04 | Control de cuota con presupuesto diario y reserva; nunca superar el límite del plan. | M |
| RF-SYNC-05 | Detección de información incompleta y cobertura por competición. | M |
| RF-SYNC-06 | Timestamps de última actualización por entidad. | M |

### RF-AI — Explicaciones
| ID | Requerimiento | Prioridad |
|---|---|---|
| RF-AI-01 | Interfaz `AIProvider`; implementación inicial determinista por plantillas. | S |
| RF-AI-02 | Las explicaciones solo citan datos presentes en la base con su origen. | M |

## 4. Requerimientos no funcionales

| ID | Categoría | Requerimiento | Criterio de aceptación |
|---|---|---|---|
| RNF-01 | Coste | ≤ 20 USD/mes en APIs. | Presupuesto configurable; alerta al 80 %. |
| RNF-02 | Cuota | Operable con 100 solicitudes/día (plan Free). | El ledger de cuota impide superar el límite configurado; test automatizado. |
| RNF-03 | Veracidad | Ningún dato deportivo inventado. | Toda fila deportiva tiene `source`; los sintéticos llevan `is_synthetic`. |
| RNF-04 | Honestidad estadística | Sin porcentajes arbitrarios ni afirmaciones de precisión sin evidencia. | Toda estimación referencia una evaluación persistida. |
| RNF-05 | Seguridad | OWASP ASVS nivel 2 como referencia. | Ver `SECURITY.md`. |
| RNF-06 | Accesibilidad | WCAG 2.2 AA. | Contraste verificado, navegación por teclado, axe sin violaciones serias en E2E. |
| RNF-07 | Rendimiento | Dashboard: LCP < 2,5 s en local con datos en BD; API p95 < 300 ms para lecturas cacheadas. | Medido en Fase 7. |
| RNF-08 | Disponibilidad degradada | Si el proveedor falla, la UI sirve datos locales con su antigüedad. | Test con circuit breaker abierto. |
| RNF-09 | Mantenibilidad | Hexagonal en API; dominio sin dependencias de framework. | Regla de lint de imports entre capas. |
| RNF-10 | Calidad | lint, typecheck, test y build en CI por PR. | GitHub Actions en verde. |
| RNF-11 | Observabilidad | Logs JSON estructurados con `requestId`; health checks. | `/health` en api y engine. |
| RNF-12 | Reproducibilidad | Experimentos reproducibles. | Re-ejecución con misma versión produce métricas idénticas. |
| RNF-13 | Tiempo | UTC en almacenamiento; America/Bogota en UI. | Columnas `timestamptz`; test de conversión. |
| RNF-14 | Idioma | UI en español (es-CO). | Textos centralizados; formatos numéricos es-CO. |
| RNF-15 | Portabilidad | Desarrollo en Windows 11; ejecución en contenedores Linux. | Scripts sin dependencias de shell POSIX en el flujo principal. |
| RNF-16 | Escalabilidad | Preparado para multi-organización. | `organization_id` en datos de usuario desde la Fase 1. |

## 5. Restricciones

- Stack obligatorio definido en el prompt maestro (ver `ARCHITECTURE.md`).
- Proveedor inicial: API-Football (API-Sports).
- No instalar dependencias globales ni cambiar configuración del sistema sin autorización.

## 6. Supuestos

- Un único usuario real en Fases 1-6.
- El usuario seguirá un conjunto acotado de competiciones (5-10) para encajar en la cuota.
- La licencia de API-Sports permite uso personal; uso comercial por verificar.

## 7. Criterios de aceptación generales

Una funcionalidad solo se considera terminada cuando está implementada, cubierta por tests de su nivel, pasa lint/typecheck/build y, si es visual, ha pasado QA visual en desktop/tablet/mobile.
