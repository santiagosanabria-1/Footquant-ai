#!/bin/sh
# Crea los roles de base de datos (ver docs/DATABASE.md §4).
# Se ejecuta solo la primera vez que se inicializa el volumen.
# Los permisos del rol de analítica sobre tablas concretas se conceden en migraciones de Prisma.
set -eu

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v app_password="$FOOTQUANT_APP_DB_PASSWORD" \
  -v analytics_password="$FOOTQUANT_ANALYTICS_DB_PASSWORD" \
  -v dbname="$POSTGRES_DB" <<'SQL'
CREATE ROLE footquant_app LOGIN PASSWORD :'app_password';
CREATE ROLE footquant_analytics_ro LOGIN PASSWORD :'analytics_password';

REVOKE ALL ON DATABASE :"dbname" FROM PUBLIC;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT CONNECT ON DATABASE :"dbname" TO footquant_app, footquant_analytics_ro;
GRANT USAGE ON SCHEMA public TO footquant_app, footquant_analytics_ro;

-- Lo que cree el migrador en adelante queda disponible para la app (DML).
-- audit_log se restringe a solo inserción en su propia migración.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO footquant_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO footquant_app;
SQL
