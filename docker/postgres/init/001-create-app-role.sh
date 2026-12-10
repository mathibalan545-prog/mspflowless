#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  --set=app_password="$SQL_APP_PASSWORD" \
  --set=admin_role="$POSTGRES_USER" \
  --set=db_name="$POSTGRES_DB" <<'SQL'
CREATE ROLE mspflow_app LOGIN PASSWORD :'app_password';

GRANT CONNECT ON DATABASE :"db_name" TO mspflow_app;
GRANT USAGE ON SCHEMA public TO mspflow_app;

ALTER DEFAULT PRIVILEGES FOR ROLE :"admin_role" IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO mspflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin_role" IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO mspflow_app;
ALTER DEFAULT PRIVILEGES FOR ROLE :"admin_role" IN SCHEMA public
  GRANT USAGE ON TYPES TO mspflow_app;
SQL
