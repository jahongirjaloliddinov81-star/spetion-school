#!/bin/bash
# Director demo tests on a local Postgres: seed twice (no duplicates, same figures),
# data/calculation/access tests, and the safety guard against non-demo databases.
set -euo pipefail
P="psql -v ON_ERROR_STOP=1 -q"
DB=${DEMO_TEST_DB:-spetion_demo_test}
PW=Local-Demo-Test-Password
$P -d postgres -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
$P -d $DB -f supabase/tests/supabase_shim.sql >/dev/null
for f in supabase/migrations/*.sql; do $P -d $DB -f "$f" >/dev/null 2>&1; done
snapshot() {
  $P -t -A -d $DB -c "select (select count(*) from auth.users)||'/'||(select count(*) from public.grade_records)||'/'||(select sum(score) from public.grade_records)||'/'||(select count(*) from public.attendance_records)||'/'||(select count(*) from public.assignment_submissions)||'/'||(select count(*) from public.library_items)"
}
PGOPTIONS="-c spetion.demo_password=$PW" $P -d $DB -f supabase/demo/seed.sql >/dev/null 2>&1
first=$(snapshot)
PGOPTIONS="-c spetion.demo_password=$PW" $P -d $DB -f supabase/demo/seed.sql >/dev/null 2>&1
second=$(snapshot)
[ "$first" = "$second" ] || { echo "FAIL: reseeding changed the data ($first -> $second)"; exit 1; }
echo "PASS: reseeding creates no duplicates and the same figures ($first)"
$P -d $DB -f supabase/demo/tests.sql 2>&1 | grep -E "PASS|FAIL|ERROR|passed" | sed 's/^psql:[^:]*:[0-9]*: NOTICE:  //'
# safety guard: add one real (non-demo) account, then both scripts must refuse and change nothing
$P -d $DB -c "insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'real.person@example.com', '{}')" >/dev/null
before=$(snapshot)
if PGOPTIONS="-c spetion.demo_password=$PW" $P -d $DB -f supabase/demo/seed.sql >/dev/null 2>&1; then echo "FAIL: seed ran on a database with a real account"; exit 1; fi
if $P -d $DB -f supabase/demo/reset.sql >/dev/null 2>&1; then echo "FAIL: reset ran on a database with a real account"; exit 1; fi
[ "$before" = "$(snapshot)" ] || { echo "FAIL: data changed after a refused run"; exit 1; }
echo "PASS: seed and reset refuse to run on a database with a real account, and change nothing"
$P -d postgres -c "drop database $DB" >/dev/null
echo "All demo checks passed."
