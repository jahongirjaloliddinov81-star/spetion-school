#!/usr/bin/env bash
# Applies all migrations + demo seed to a throw-away local PostgreSQL database
# and runs the Row Level Security test suite. Needs PostgreSQL 15+ client tools.
#   PGHOST=/tmp PGPORT=5432 PGUSER=postgres npm run test:db
set -euo pipefail
DB=${TEST_DB:-spetion_rls_test}
P="psql -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d $DB -f supabase/tests/supabase_shim.sql
for f in supabase/migrations/*.sql; do echo "applying $f"; $P -d $DB -f "$f"; done
$P -d $DB -f supabase/seed.sql
$P -d $DB -f supabase/tests/rls_tests.sql 2>&1 | grep -E "PASS|FAIL|passed|ERROR" | sed 's/^psql:[^ ]* //'
$P -d postgres -c "drop database $DB"
