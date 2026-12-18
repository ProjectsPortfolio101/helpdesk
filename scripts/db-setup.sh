#!/usr/bin/env bash
# Gives the local compose database the production-shape owner login, helpdesk_migrator, and makes it the
# owner of the database, of schema public and of everything in it. INFRA-04 (architect answer C1), ADR 0002.
# Why: migrate() refuses a superuser or BYPASSRLS login, and the compose Postgres is created with a
# superuser (POSTGRES_USER). Run this once after `pnpm stack:up`, then migrate as helpdesk_migrator:
#   pnpm db:setup
#   read -rs POSTGRES_MIGRATOR_PASSWORD && export POSTGRES_MIGRATOR_PASSWORD   # prompt: nothing typed into history
#   MIGRATION_DATABASE_URL="postgres://helpdesk_migrator:${POSTGRES_MIGRATOR_PASSWORD}@127.0.0.1:5432/<db>" pnpm --filter @helpdesk/db db:migrate
# (The shell fills in the password when the command runs, so history keeps only the variable name. A password
# with characters such as @ or / must be URL-encoded inside that URL.)
# Safe to run twice: it only creates what is missing and only changes an owner that differs; it deletes
# nothing and drops nothing. The whole change is one transaction, so a failure leaves the database as it was.
# The password is POSTGRES_MIGRATOR_PASSWORD from the environment or, when that is unset, from .env (only
# that one key is read; nothing is sourced). Running again re-applies it, so editing the line and running
# the script rotates the password.
# Local development only: the bootstrap superuser is used here and nowhere else. In production the owner is
# created by the G4 runbook, not by this script.
set -euo pipefail
cd "$(dirname "$0")/.."

password=${POSTGRES_MIGRATOR_PASSWORD:-}
if [ -z "$password" ] && [ -f .env ]; then
  # Read the one key we need. Not `. .env`: that would run whatever a value contains.
  password=$(sed -n 's/^POSTGRES_MIGRATOR_PASSWORD=//p' .env | tail -n 1 | tr -d '\r')
  case "$password" in
    \"*\") password=${password#\"}; password=${password%\"} ;;
    \'*\') password=${password#\'}; password=${password%\'} ;;
  esac
fi
[ -n "$password" ] || {
  echo "db-setup: POSTGRES_MIGRATOR_PASSWORD is not set. Add it to .env (see .env.example) or export it." >&2
  exit 1
}

[ -n "$(docker compose ps --status running -q postgres)" ] || {
  echo "db-setup: the postgres service is not running. Run pnpm stack:up first." >&2
  exit 1
}

# The password reaches psql through the environment (-e NAME, no value on the command line) and is quoted by
# psql itself (:'mpw'), so no character in it can end the SQL string. The login and database names come from
# the container's own POSTGRES_USER and POSTGRES_DB, so this script needs no other value from .env.
# The SQL is read from stdin; the heredoc is quoted so the shell expands nothing in it.
export MIGRATOR_PASSWORD=$password
docker compose exec -T -e MIGRATOR_PASSWORD postgres sh -c \
  'exec psql -X -q -1 -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f -' <<'SQL'
\getenv mpw MIGRATOR_PASSWORD

-- Keep the password out of the server log. psql puts it into the ALTER ROLE below as a plain string, so the
-- server would write the statement to its log if statement logging were on (log_statement), if the statement
-- were slow (log_min_duration_statement) or if it failed (log_min_error_statement). The three settings
-- need a superuser, which this login is. SET LOCAL lasts only to the end of this transaction, and it
-- comes first so that nothing below can be logged. If one of these were refused, ON_ERROR_STOP would end
-- the run before the password is sent.
SET LOCAL log_statement = 'none';
SET LOCAL log_min_duration_statement = -1;
SET LOCAL log_min_error_statement = 'panic';

-- The login. NOSUPERUSER NOBYPASSRLS is the point of the script; CREATEROLE because migration 0001 creates
-- the two app roles; NOCREATEDB because it never needs to. The ALTER runs every time, so a role that
-- already existed with other attributes is corrected, and the password follows .env.
SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'helpdesk_migrator') AS missing \gset
\if :missing
  CREATE ROLE helpdesk_migrator LOGIN NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB NOREPLICATION;
\endif
ALTER ROLE helpdesk_migrator WITH LOGIN NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB NOREPLICATION PASSWORD :'mpw';

-- Ownership, object by object, and only where it differs, so a second run issues no ALTER at all.
-- Database and schema first: a table cannot move to an owner that may not create in its schema.
SELECT format('ALTER DATABASE %I OWNER TO helpdesk_migrator', datname)
  FROM pg_database
 WHERE datname = current_database() AND pg_get_userbyid(datdba) <> 'helpdesk_migrator'
\gexec

SELECT 'ALTER SCHEMA public OWNER TO helpdesk_migrator'
  FROM pg_namespace
 WHERE nspname = 'public' AND pg_get_userbyid(nspowner) <> 'helpdesk_migrator'
\gexec

-- Tables, views and the like. A table's own sequences (serial, identity) change owner with it.
SELECT format('ALTER %s %I.%I OWNER TO helpdesk_migrator',
              CASE c.relkind WHEN 'v' THEN 'VIEW' WHEN 'm' THEN 'MATERIALIZED VIEW'
                             WHEN 'f' THEN 'FOREIGN TABLE' ELSE 'TABLE' END,
              n.nspname, c.relname)
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
   AND pg_get_userbyid(c.relowner) <> 'helpdesk_migrator'
 ORDER BY c.oid
\gexec

-- Sequences that belong to no table. Postgres refuses ALTER SEQUENCE OWNER on one that is linked to a
-- table column ("is linked to table"), and those were handled above, so they are left out here.
SELECT format('ALTER SEQUENCE %I.%I OWNER TO helpdesk_migrator', n.nspname, c.relname)
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public' AND c.relkind = 'S'
   AND pg_get_userbyid(c.relowner) <> 'helpdesk_migrator'
   AND NOT EXISTS (SELECT FROM pg_depend d
                    WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid
                      AND d.refclassid = 'pg_class'::regclass AND d.deptype IN ('a', 'i'))
 ORDER BY c.oid
\gexec

-- Functions, procedures and aggregates, including the ones the pg_trgm extension installed in public.
SELECT format('ALTER ROUTINE %I.%I(%s) OWNER TO helpdesk_migrator',
              n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'public' AND pg_get_userbyid(p.proowner) <> 'helpdesk_migrator'
 ORDER BY p.oid
\gexec

-- Check our own work: anything still owned by someone else stops the script and rolls everything back,
-- instead of leaving a half-owned database that fails later in a migration.
SELECT (
  EXISTS (SELECT FROM pg_database WHERE datname = current_database() AND pg_get_userbyid(datdba) <> 'helpdesk_migrator')
  OR EXISTS (SELECT FROM pg_namespace WHERE nspname = 'public' AND pg_get_userbyid(nspowner) <> 'helpdesk_migrator')
  OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
              WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
                AND pg_get_userbyid(c.relowner) <> 'helpdesk_migrator')
  OR EXISTS (SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND pg_get_userbyid(p.proowner) <> 'helpdesk_migrator')
) AS leftover \gset
\if :leftover
  DO $$ BEGIN RAISE EXCEPTION 'db-setup: something in the database or in schema public is still not owned by helpdesk_migrator'; END $$;
\endif
SQL

echo "db-setup: helpdesk_migrator owns the database and schema public. Migrate as it with MIGRATION_DATABASE_URL."
