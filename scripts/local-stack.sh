#!/bin/bash
# Developer tool used for the automated browser tests in this repository: runs Supabase Auth (GoTrue) and
# PostgREST binaries against a local PostgreSQL without Docker. Paths reflect the CI sandbox; adapt before use.
# Most people should use `npx supabase start` (Docker) instead.
# Bring up Postgres DB "e2e" + Auth + PostgREST + gateway for end-to-end testing.
set -e
cd /home/claude/spetion
P="psql -h /tmp -p 54329 -U postgres -v ON_ERROR_STOP=1 -q"
SECRET=super-secret-jwt-token-with-at-least-32-characters-long
pkill -f "stack/bin/auth" || true; pkill -f "stack/bin/postgrest" || true; pkill -f gateway.mjs || true; sleep 1
$P -d postgres -c "drop database if exists e2e" -c "create database e2e"
$P -d postgres <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname='authenticator') then create role authenticator login noinherit; end if;
  if not exists (select 1 from pg_roles where rolname='supabase_auth_admin') then create role supabase_auth_admin login createrole; end if;
end \$\$;
grant anon, authenticated, service_role to authenticator;
SQL
$P -d e2e -c "create schema auth authorization supabase_auth_admin; grant create on database e2e to supabase_auth_admin;"
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin@127.0.0.1:54329/e2e?search_path=auth&sslmode=disable" \
  GOTRUE_JWT_SECRET=$SECRET GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role \
  GOTRUE_SITE_URL=http://localhost:3000 API_EXTERNAL_URL=http://localhost:54321/auth/v1 GOTRUE_API_HOST=127.0.0.1 PORT=9999 \
  GOTRUE_DISABLE_SIGNUP=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_DB_MIGRATIONS_PATH=/tmp/stack/bin/migrations \
  GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_SMTP_HOST= GOTRUE_LOG_LEVEL=warn
nohup /tmp/stack/bin/auth > /tmp/stack/auth.log 2>&1 &
for i in $(seq 1 30); do curl -sf http://127.0.0.1:9999/health >/dev/null && break; sleep 1; done
curl -sf http://127.0.0.1:9999/health >/dev/null || { cat /tmp/stack/auth.log; exit 1; }
$P -d e2e -c "grant usage on schema auth to postgres; alter role supabase_auth_admin nologin; alter role supabase_auth_admin login;" >/dev/null
$P -d e2e -f supabase/tests/e2e_shim.sql
for f in supabase/migrations/*.sql; do $P -d e2e -f $f; done
$P -d e2e -f supabase/seed.sql
cat > /tmp/stack/pgrst.conf <<CONF
db-uri = "postgres://authenticator@127.0.0.1:54329/e2e"
db-schemas = "public,storage"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-port = 3001
server-host = "127.0.0.1"
CONF
nohup /tmp/stack/bin/postgrest /tmp/stack/pgrst.conf > /tmp/stack/pgrst.log 2>&1 &
nohup node scripts/gateway.mjs > /tmp/stack/gw.log 2>&1 &
sleep 2
node scripts/jwt.mjs $SECRET > /tmp/stack/keys.json
echo "stack up"
