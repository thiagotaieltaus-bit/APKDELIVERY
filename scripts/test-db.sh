#!/usr/bin/env bash
# Prueba las migraciones en un Postgres local: crea una base limpia, aplica todo y corre supabase/tests/run.sql.
# Uso: PGHOST=/var/tmp/pgtest PGPORT=5499 PGUSER=postgres ./scripts/test-db.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=pp_test
dropdb --if-exists "$DB" && createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/auth_stub.sql
for f in supabase/migrations/*_schema.sql supabase/migrations/*_functions.sql; do
  psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"
done
psql -X -d "$DB" -f supabase/tests/run.sql
