#!/usr/bin/env bash
# Levanta un Postgres temporal y ejecuta las pruebas de privacidad. No toca ninguna base existente.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | tail -1)}
D=$(mktemp -d); trap '"$BIN/pg_ctl" -D "$D/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$D"' EXIT
"$BIN/initdb" -D "$D/data" -U postgres >/dev/null
"$BIN/pg_ctl" -D "$D/data" -o "-k $D -p 54329 -c listen_addresses=''" -l "$D/log" start >/dev/null
P=("$BIN/psql" -h "$D" -p 54329 -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -f tests/stub_supabase.sql
for f in migrations/*.sql; do "${P[@]}" -f "$f"; done
"${P[@]}" -f tests/privacy_test.sql
echo "PRUEBAS DE PRIVACIDAD: OK"
# Sincronización de punta a punta (necesita las dependencias de Node instaladas)
if [ -d node_modules ] || [ -d ../node_modules ]; then
  "${P[@]}" -c "create database sinc" && S=("$BIN/psql" -h "$D" -p 54329 -U postgres -d sinc -v ON_ERROR_STOP=1 -q)
  "${S[@]}" -c "drop schema if exists auth cascade" -f <(grep -v '^create role' tests/stub_supabase.sql)
  for f in migrations/*.sql; do "${S[@]}" -f "$f"; done
  (cd .. && SYNC_PGHOST="$D" npx vitest run supabase/tests/sync.test.ts)
fi
