-- CreateEnum
CREATE TYPE "data_kind" AS ENUM ('observed', 'estimate', 'simulation', 'synthetic');

-- CreateEnum
CREATE TYPE "user_status" AS ENUM ('active', 'invited', 'disabled');

-- CreateEnum
CREATE TYPE "competition_type" AS ENUM ('league', 'cup', 'other');

-- CreateEnum
CREATE TYPE "sync_run_status" AS ENUM ('running', 'succeeded', 'partial', 'failed', 'skipped_quota');

-- CreateEnum
CREATE TYPE "model_version_status" AS ENUM ('draft', 'evaluated', 'active', 'retired');

-- CreateTable
CREATE TABLE "organization" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(64) NOT NULL,
    "plan" VARCHAR(32) NOT NULL DEFAULT 'personal',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_user" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" VARCHAR(255),
    "display_name" VARCHAR(120) NOT NULL,
    "status" "user_status" NOT NULL DEFAULT 'invited',
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "app_user_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission" (
    "id" UUID NOT NULL,
    "key" VARCHAR(96) NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permission" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permission_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "membership" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "membership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "ip" VARCHAR(45),
    "user_agent" VARCHAR(512),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "favorite_team" (
    "organization_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "favorite_team_pkey" PRIMARY KEY ("organization_id","user_id","team_id")
);

-- CreateTable
CREATE TABLE "tracked_competition" (
    "organization_id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "priority" SMALLINT NOT NULL DEFAULT 100,
    "sync_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tracked_competition_pkey" PRIMARY KEY ("organization_id","competition_id")
);

-- CreateTable
CREATE TABLE "country" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(8),
    "flag_url" VARCHAR(512),
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "country_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "country_id" UUID,
    "name" VARCHAR(160) NOT NULL,
    "type" "competition_type" NOT NULL DEFAULT 'other',
    "logo_url" VARCHAR(512),
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "competition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "season" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "year" SMALLINT NOT NULL,
    "starts_on" DATE,
    "ends_on" DATE,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "provider_coverage" JSONB,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "season_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "city" VARCHAR(120),
    "capacity" INTEGER,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "venue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "short_name" VARCHAR(16),
    "country_id" UUID,
    "venue_id" UUID,
    "logo_url" VARCHAR(512),
    "founded" SMALLINT,
    "is_national" BOOLEAN NOT NULL DEFAULT false,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "team_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "player" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "first_name" VARCHAR(120),
    "last_name" VARCHAR(120),
    "birth_date" DATE,
    "nationality" VARCHAR(120),
    "height_cm" SMALLINT,
    "weight_kg" SMALLINT,
    "photo_url" VARCHAR(512),
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_season" (
    "team_id" UUID NOT NULL,
    "season_id" UUID NOT NULL,

    CONSTRAINT "team_season_pkey" PRIMARY KEY ("team_id","season_id")
);

-- CreateTable
CREATE TABLE "squad_member" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "position" VARCHAR(32),
    "shirt_number" SMALLINT,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "squad_member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referee" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "referee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixture" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "external_id" VARCHAR(64) NOT NULL,
    "season_id" UUID NOT NULL,
    "round" VARCHAR(96),
    "kickoff_at" TIMESTAMPTZ(3) NOT NULL,
    "status_code" VARCHAR(16) NOT NULL,
    "status_elapsed" SMALLINT,
    "home_team_id" UUID NOT NULL,
    "away_team_id" UUID NOT NULL,
    "venue_id" UUID,
    "referee_id" UUID,
    "home_goals" SMALLINT,
    "away_goals" SMALLINT,
    "ht_home_goals" SMALLINT,
    "ht_away_goals" SMALLINT,
    "et_home_goals" SMALLINT,
    "et_away_goals" SMALLINT,
    "pen_home_goals" SMALLINT,
    "pen_away_goals" SMALLINT,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixture_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fixture_team_stat" (
    "fixture_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "stat_key" VARCHAR(64) NOT NULL,
    "value_numeric" DECIMAL(12,4),
    "value_text" VARCHAR(64),
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixture_team_stat_pkey" PRIMARY KEY ("fixture_id","team_id","stat_key")
);

-- CreateTable
CREATE TABLE "fixture_event" (
    "id" UUID NOT NULL,
    "fixture_id" UUID NOT NULL,
    "team_id" UUID,
    "player_id" UUID,
    "assist_player_id" UUID,
    "minute" SMALLINT NOT NULL,
    "extra_minute" SMALLINT,
    "type" VARCHAR(32) NOT NULL,
    "detail" VARCHAR(96),
    "comments" VARCHAR(255),
    "event_hash" CHAR(64) NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixture_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lineup" (
    "id" UUID NOT NULL,
    "fixture_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "formation" VARCHAR(16),
    "coach_name" VARCHAR(160),
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lineup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lineup_player" (
    "lineup_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "is_starter" BOOLEAN NOT NULL,
    "position" VARCHAR(16),
    "grid" VARCHAR(8),
    "shirt_number" SMALLINT,

    CONSTRAINT "lineup_player_pkey" PRIMARY KEY ("lineup_id","player_id")
);

-- CreateTable
CREATE TABLE "fixture_player_stat" (
    "fixture_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "minutes" SMALLINT,
    "rating" DECIMAL(4,2),
    "goals" SMALLINT,
    "assists" SMALLINT,
    "shots_total" SMALLINT,
    "shots_on" SMALLINT,
    "yellow_cards" SMALLINT,
    "red_cards" SMALLINT,
    "extra" JSONB,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fixture_player_stat_pkey" PRIMARY KEY ("fixture_id","player_id")
);

-- CreateTable
CREATE TABLE "player_season_stat" (
    "player_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "appearances" SMALLINT,
    "minutes" INTEGER,
    "goals" SMALLINT,
    "assists" SMALLINT,
    "shots_total" SMALLINT,
    "shots_on" SMALLINT,
    "extra" JSONB,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "player_season_stat_pkey" PRIMARY KEY ("player_id","team_id","season_id")
);

-- CreateTable
CREATE TABLE "injury" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "fixture_id" UUID,
    "type" VARCHAR(64),
    "reason" VARCHAR(160) NOT NULL,
    "reported_at" TIMESTAMPTZ(3),
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "injury_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "standing_snapshot" (
    "id" UUID NOT NULL,
    "season_id" UUID NOT NULL,
    "taken_at" TIMESTAMPTZ(3) NOT NULL,
    "round" VARCHAR(96),
    "content_hash" CHAR(64) NOT NULL,
    "is_synthetic" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "standing_snapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "standing_row" (
    "snapshot_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "group_name" VARCHAR(96) NOT NULL DEFAULT '',
    "rank" SMALLINT NOT NULL,
    "points" SMALLINT NOT NULL,
    "played" SMALLINT NOT NULL,
    "win" SMALLINT NOT NULL,
    "draw" SMALLINT NOT NULL,
    "loss" SMALLINT NOT NULL,
    "goals_for" SMALLINT NOT NULL,
    "goals_against" SMALLINT NOT NULL,
    "form" VARCHAR(16),

    CONSTRAINT "standing_row_pkey" PRIMARY KEY ("snapshot_id","group_name","team_id")
);

-- CreateTable
CREATE TABLE "model" (
    "id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "family" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_version" (
    "id" UUID NOT NULL,
    "model_id" UUID NOT NULL,
    "version" VARCHAR(32) NOT NULL,
    "code_hash" VARCHAR(64) NOT NULL,
    "params" JSONB NOT NULL,
    "dataset_hash" CHAR(64) NOT NULL,
    "train_from" TIMESTAMPTZ(3) NOT NULL,
    "train_to" TIMESTAMPTZ(3) NOT NULL,
    "as_of" TIMESTAMPTZ(3) NOT NULL,
    "seed" INTEGER NOT NULL,
    "artifact_path" VARCHAR(512),
    "status" "model_version_status" NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_version_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_evaluation" (
    "id" UUID NOT NULL,
    "model_version_id" UUID NOT NULL,
    "scope" JSONB NOT NULL,
    "split" VARCHAR(32) NOT NULL,
    "n_samples" INTEGER NOT NULL,
    "brier" DECIMAL(10,6),
    "log_loss" DECIMAL(10,6),
    "mae" DECIMAL(10,6),
    "rmse" DECIMAL(10,6),
    "baseline_key" VARCHAR(64) NOT NULL,
    "baseline_brier" DECIMAL(10,6),
    "baseline_log_loss" DECIMAL(10,6),
    "evaluated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_evaluation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calibration_bin" (
    "evaluation_id" UUID NOT NULL,
    "bin_lower" DECIMAL(6,4) NOT NULL,
    "bin_upper" DECIMAL(6,4) NOT NULL,
    "mean_predicted" DECIMAL(8,6) NOT NULL,
    "observed_frequency" DECIMAL(8,6) NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "calibration_bin_pkey" PRIMARY KEY ("evaluation_id","bin_lower")
);

-- CreateTable
CREATE TABLE "prediction" (
    "id" UUID NOT NULL,
    "model_version_id" UUID NOT NULL,
    "evaluation_id" UUID NOT NULL,
    "fixture_id" UUID NOT NULL,
    "data_kind" "data_kind" NOT NULL,
    "payload" JSONB NOT NULL,
    "as_of" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prediction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "experiment" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "config" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "experiment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "experiment_run" (
    "id" UUID NOT NULL,
    "experiment_id" UUID NOT NULL,
    "model_version_id" UUID,
    "status" VARCHAR(32) NOT NULL,
    "metrics" JSONB,
    "error" TEXT,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "experiment_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_request_log" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(32) NOT NULL,
    "endpoint" VARCHAR(128) NOT NULL,
    "params_hash" CHAR(64) NOT NULL,
    "status_code" SMALLINT,
    "duration_ms" INTEGER NOT NULL,
    "from_cache" BOOLEAN NOT NULL,
    "quota_cost" SMALLINT NOT NULL DEFAULT 0,
    "error_code" VARCHAR(64),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_request_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quota_usage_daily" (
    "provider" VARCHAR(32) NOT NULL,
    "usage_date" DATE NOT NULL,
    "used" INTEGER NOT NULL DEFAULT 0,
    "limit" INTEGER NOT NULL,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "quota_usage_daily_pkey" PRIMARY KEY ("provider","usage_date")
);

-- CreateTable
CREATE TABLE "sync_job" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(64) NOT NULL,
    "competition_id" UUID,
    "season_id" UUID,
    "schedule" VARCHAR(64),
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sync_job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_run" (
    "id" UUID NOT NULL,
    "sync_job_id" UUID NOT NULL,
    "status" "sync_run_status" NOT NULL,
    "requests_used" INTEGER NOT NULL DEFAULT 0,
    "records_upserted" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),

    CONSTRAINT "sync_run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "data_coverage" (
    "season_id" UUID NOT NULL,
    "resource" VARCHAR(32) NOT NULL,
    "provider_flag" BOOLEAN,
    "observed_ratio" DECIMAL(5,4),
    "last_checked_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "data_coverage_pkey" PRIMARY KEY ("season_id","resource")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL,
    "organization_id" UUID,
    "actor_user_id" UUID,
    "action" VARCHAR(96) NOT NULL,
    "target_type" VARCHAR(64),
    "target_id" VARCHAR(64),
    "metadata" JSONB,
    "ip" VARCHAR(45),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_setting" (
    "organization_id" UUID NOT NULL,
    "key" VARCHAR(96) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "app_setting_pkey" PRIMARY KEY ("organization_id","key")
);

-- CreateIndex
CREATE UNIQUE INDEX "organization_slug_key" ON "organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "app_user_email_key" ON "app_user"("email");

-- CreateIndex
CREATE UNIQUE INDEX "role_organization_id_key_key" ON "role"("organization_id", "key");

-- CreateIndex
CREATE UNIQUE INDEX "permission_key_key" ON "permission"("key");

-- CreateIndex
CREATE INDEX "role_permission_permission_id_idx" ON "role_permission"("permission_id");

-- CreateIndex
CREATE INDEX "membership_user_id_idx" ON "membership"("user_id");

-- CreateIndex
CREATE INDEX "membership_role_id_idx" ON "membership"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_organization_id_user_id_key" ON "membership"("organization_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "session_token_hash_key" ON "session"("token_hash");

-- CreateIndex
CREATE INDEX "session_user_id_idx" ON "session"("user_id");

-- CreateIndex
CREATE INDEX "session_expires_at_idx" ON "session"("expires_at");

-- CreateIndex
CREATE INDEX "favorite_team_team_id_idx" ON "favorite_team"("team_id");

-- CreateIndex
CREATE INDEX "tracked_competition_competition_id_idx" ON "tracked_competition"("competition_id");

-- CreateIndex
CREATE UNIQUE INDEX "country_provider_external_id_key" ON "country"("provider", "external_id");

-- CreateIndex
CREATE INDEX "competition_country_id_idx" ON "competition"("country_id");

-- CreateIndex
CREATE UNIQUE INDEX "competition_provider_external_id_key" ON "competition"("provider", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "season_competition_id_year_key" ON "season"("competition_id", "year");

-- CreateIndex
CREATE UNIQUE INDEX "venue_provider_external_id_key" ON "venue"("provider", "external_id");

-- CreateIndex
CREATE INDEX "team_country_id_idx" ON "team"("country_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_provider_external_id_key" ON "team"("provider", "external_id");

-- CreateIndex
CREATE UNIQUE INDEX "player_provider_external_id_key" ON "player"("provider", "external_id");

-- CreateIndex
CREATE INDEX "team_season_season_id_idx" ON "team_season"("season_id");

-- CreateIndex
CREATE INDEX "squad_member_player_id_idx" ON "squad_member"("player_id");

-- CreateIndex
CREATE INDEX "squad_member_season_id_idx" ON "squad_member"("season_id");

-- CreateIndex
CREATE UNIQUE INDEX "squad_member_team_id_season_id_player_id_key" ON "squad_member"("team_id", "season_id", "player_id");

-- CreateIndex
CREATE UNIQUE INDEX "referee_name_key" ON "referee"("name");

-- CreateIndex
CREATE INDEX "fixture_kickoff_at_idx" ON "fixture"("kickoff_at");

-- CreateIndex
CREATE INDEX "fixture_season_id_kickoff_at_idx" ON "fixture"("season_id", "kickoff_at");

-- CreateIndex
CREATE INDEX "fixture_home_team_id_kickoff_at_idx" ON "fixture"("home_team_id", "kickoff_at");

-- CreateIndex
CREATE INDEX "fixture_away_team_id_kickoff_at_idx" ON "fixture"("away_team_id", "kickoff_at");

-- CreateIndex
CREATE UNIQUE INDEX "fixture_provider_external_id_key" ON "fixture"("provider", "external_id");

-- CreateIndex
CREATE INDEX "fixture_team_stat_team_id_stat_key_idx" ON "fixture_team_stat"("team_id", "stat_key");

-- CreateIndex
CREATE INDEX "fixture_event_player_id_idx" ON "fixture_event"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "fixture_event_fixture_id_event_hash_key" ON "fixture_event"("fixture_id", "event_hash");

-- CreateIndex
CREATE UNIQUE INDEX "lineup_fixture_id_team_id_key" ON "lineup"("fixture_id", "team_id");

-- CreateIndex
CREATE INDEX "lineup_player_player_id_idx" ON "lineup_player"("player_id");

-- CreateIndex
CREATE INDEX "fixture_player_stat_player_id_idx" ON "fixture_player_stat"("player_id");

-- CreateIndex
CREATE INDEX "fixture_player_stat_team_id_idx" ON "fixture_player_stat"("team_id");

-- CreateIndex
CREATE INDEX "player_season_stat_season_id_idx" ON "player_season_stat"("season_id");

-- CreateIndex
CREATE INDEX "player_season_stat_team_id_season_id_idx" ON "player_season_stat"("team_id", "season_id");

-- CreateIndex
CREATE INDEX "injury_team_id_idx" ON "injury"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "injury_player_id_fixture_id_reason_key" ON "injury"("player_id", "fixture_id", "reason");

-- CreateIndex
CREATE INDEX "standing_snapshot_season_id_taken_at_idx" ON "standing_snapshot"("season_id", "taken_at");

-- CreateIndex
CREATE UNIQUE INDEX "standing_snapshot_season_id_content_hash_key" ON "standing_snapshot"("season_id", "content_hash");

-- CreateIndex
CREATE INDEX "standing_row_team_id_idx" ON "standing_row"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "model_key_key" ON "model"("key");

-- CreateIndex
CREATE UNIQUE INDEX "model_version_model_id_version_key" ON "model_version"("model_id", "version");

-- CreateIndex
CREATE INDEX "model_evaluation_model_version_id_idx" ON "model_evaluation"("model_version_id");

-- CreateIndex
CREATE INDEX "prediction_fixture_id_idx" ON "prediction"("fixture_id");

-- CreateIndex
CREATE UNIQUE INDEX "prediction_model_version_id_fixture_id_key" ON "prediction"("model_version_id", "fixture_id");

-- CreateIndex
CREATE INDEX "experiment_organization_id_idx" ON "experiment"("organization_id");

-- CreateIndex
CREATE INDEX "experiment_run_experiment_id_idx" ON "experiment_run"("experiment_id");

-- CreateIndex
CREATE INDEX "api_request_log_requested_at_idx" ON "api_request_log"("requested_at");

-- CreateIndex
CREATE INDEX "api_request_log_provider_endpoint_requested_at_idx" ON "api_request_log"("provider", "endpoint", "requested_at");

-- CreateIndex
CREATE INDEX "sync_job_competition_id_idx" ON "sync_job"("competition_id");

-- CreateIndex
CREATE INDEX "sync_run_sync_job_id_started_at_idx" ON "sync_run"("sync_job_id", "started_at");

-- CreateIndex
CREATE INDEX "audit_log_organization_id_created_at_idx" ON "audit_log"("organization_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_log_actor_user_id_idx" ON "audit_log"("actor_user_id");

-- AddForeignKey
ALTER TABLE "role" ADD CONSTRAINT "role_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permission" ADD CONSTRAINT "role_permission_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership" ADD CONSTRAINT "membership_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session" ADD CONSTRAINT "session_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_team" ADD CONSTRAINT "favorite_team_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_team" ADD CONSTRAINT "favorite_team_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "app_user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "favorite_team" ADD CONSTRAINT "favorite_team_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_competition" ADD CONSTRAINT "tracked_competition_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tracked_competition" ADD CONSTRAINT "tracked_competition_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition" ADD CONSTRAINT "competition_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "country"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "season" ADD CONSTRAINT "season_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team" ADD CONSTRAINT "team_country_id_fkey" FOREIGN KEY ("country_id") REFERENCES "country"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team" ADD CONSTRAINT "team_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_season" ADD CONSTRAINT "team_season_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_season" ADD CONSTRAINT "team_season_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_member" ADD CONSTRAINT "squad_member_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_member" ADD CONSTRAINT "squad_member_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "squad_member" ADD CONSTRAINT "squad_member_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_home_team_id_fkey" FOREIGN KEY ("home_team_id") REFERENCES "team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_away_team_id_fkey" FOREIGN KEY ("away_team_id") REFERENCES "team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venue"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_referee_id_fkey" FOREIGN KEY ("referee_id") REFERENCES "referee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_team_stat" ADD CONSTRAINT "fixture_team_stat_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_team_stat" ADD CONSTRAINT "fixture_team_stat_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_event" ADD CONSTRAINT "fixture_event_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_event" ADD CONSTRAINT "fixture_event_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_event" ADD CONSTRAINT "fixture_event_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_event" ADD CONSTRAINT "fixture_event_assist_player_id_fkey" FOREIGN KEY ("assist_player_id") REFERENCES "player"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lineup" ADD CONSTRAINT "lineup_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lineup" ADD CONSTRAINT "lineup_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lineup_player" ADD CONSTRAINT "lineup_player_lineup_id_fkey" FOREIGN KEY ("lineup_id") REFERENCES "lineup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lineup_player" ADD CONSTRAINT "lineup_player_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_player_stat" ADD CONSTRAINT "fixture_player_stat_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_player_stat" ADD CONSTRAINT "fixture_player_stat_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fixture_player_stat" ADD CONSTRAINT "fixture_player_stat_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_season_stat" ADD CONSTRAINT "player_season_stat_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_season_stat" ADD CONSTRAINT "player_season_stat_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_season_stat" ADD CONSTRAINT "player_season_stat_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury" ADD CONSTRAINT "injury_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury" ADD CONSTRAINT "injury_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury" ADD CONSTRAINT "injury_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standing_snapshot" ADD CONSTRAINT "standing_snapshot_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standing_row" ADD CONSTRAINT "standing_row_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "standing_snapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "standing_row" ADD CONSTRAINT "standing_row_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "team"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_version" ADD CONSTRAINT "model_version_model_id_fkey" FOREIGN KEY ("model_id") REFERENCES "model"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_evaluation" ADD CONSTRAINT "model_evaluation_model_version_id_fkey" FOREIGN KEY ("model_version_id") REFERENCES "model_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "calibration_bin" ADD CONSTRAINT "calibration_bin_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "model_evaluation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction" ADD CONSTRAINT "prediction_model_version_id_fkey" FOREIGN KEY ("model_version_id") REFERENCES "model_version"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction" ADD CONSTRAINT "prediction_evaluation_id_fkey" FOREIGN KEY ("evaluation_id") REFERENCES "model_evaluation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prediction" ADD CONSTRAINT "prediction_fixture_id_fkey" FOREIGN KEY ("fixture_id") REFERENCES "fixture"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "experiment" ADD CONSTRAINT "experiment_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "experiment_run" ADD CONSTRAINT "experiment_run_experiment_id_fkey" FOREIGN KEY ("experiment_id") REFERENCES "experiment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "experiment_run" ADD CONSTRAINT "experiment_run_model_version_id_fkey" FOREIGN KEY ("model_version_id") REFERENCES "model_version"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_job" ADD CONSTRAINT "sync_job_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_job" ADD CONSTRAINT "sync_job_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_run" ADD CONSTRAINT "sync_run_sync_job_id_fkey" FOREIGN KEY ("sync_job_id") REFERENCES "sync_job"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "data_coverage" ADD CONSTRAINT "data_coverage_season_id_fkey" FOREIGN KEY ("season_id") REFERENCES "season"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app_setting" ADD CONSTRAINT "app_setting_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────
-- Restricciones e índices que Prisma no expresa en el esquema
-- ─────────────────────────────────────────────────────────────

-- Un partido no puede enfrentar a un equipo consigo mismo.
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_distinct_teams_check" CHECK ("home_team_id" <> "away_team_id");

-- Marcadores y contadores no negativos.
ALTER TABLE "fixture" ADD CONSTRAINT "fixture_goals_non_negative_check" CHECK (
  coalesce("home_goals", 0) >= 0 AND coalesce("away_goals", 0) >= 0
);
ALTER TABLE "quota_usage_daily" ADD CONSTRAINT "quota_usage_daily_counts_check" CHECK (
  "used" >= 0 AND "reserved" >= 0 AND "limit" >= 0
);
ALTER TABLE "data_coverage" ADD CONSTRAINT "data_coverage_ratio_check" CHECK (
  "observed_ratio" IS NULL OR ("observed_ratio" >= 0 AND "observed_ratio" <= 1)
);

-- Una predicción solo puede ser estimación o simulación (ADR-0008).
ALTER TABLE "prediction" ADD CONSTRAINT "prediction_data_kind_check" CHECK ("data_kind" IN ('estimate', 'simulation'));

-- Emails almacenados en minúsculas (unicidad sin distinción de mayúsculas).
ALTER TABLE "app_user" ADD CONSTRAINT "app_user_email_lowercase_check" CHECK ("email" = lower("email"));

-- Ventana temporal coherente en versiones de modelo (control de leakage).
ALTER TABLE "model_version" ADD CONSTRAINT "model_version_time_window_check" CHECK (
  "train_from" <= "train_to" AND "train_to" <= "as_of"
);
