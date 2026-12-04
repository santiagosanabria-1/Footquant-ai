-- Índices únicos parciales (Prisma no los modela; no generan drift).

-- Roles de sistema (organization_id NULL) con clave única.
CREATE UNIQUE INDEX "role_system_key_key" ON "role" ("key") WHERE "organization_id" IS NULL;

-- Lesiones sin partido asociado: una por jugador y motivo.
CREATE UNIQUE INDEX "injury_player_reason_without_fixture_key" ON "injury" ("player_id", "reason") WHERE "fixture_id" IS NULL;

-- Permisos por rol de base de datos (docs/DATABASE.md §4). Los roles se crean en
-- infrastructure/docker/postgres/init; si no existen (p. ej. otra instalación), se omite.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'footquant_app') THEN
    -- audit_log es de solo inserción para la aplicación.
    REVOKE UPDATE, DELETE, TRUNCATE ON TABLE "audit_log" FROM footquant_app;
    GRANT SELECT, INSERT ON TABLE "audit_log" TO footquant_app;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'footquant_analytics_ro') THEN
    -- El motor estadístico solo lee catálogo deportivo y modelos; nunca identidad ni sesiones.
    GRANT SELECT ON TABLE
      "country", "competition", "season", "venue", "team", "player", "team_season",
      "squad_member", "referee", "fixture", "fixture_team_stat", "fixture_event",
      "lineup", "lineup_player", "fixture_player_stat", "player_season_stat", "injury",
      "standing_snapshot", "standing_row", "data_coverage",
      "model", "model_version", "model_evaluation", "calibration_bin", "prediction"
    TO footquant_analytics_ro;
  END IF;
END
$$;
