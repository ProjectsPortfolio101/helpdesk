-- Prints SQL that re-creates the application roles of this Postgres server, one statement per line.
-- INFRA-04 (follow-up A1 of INFRA-02a), SEC-09. Run by backup-run.sh as `psql -X -At -f`; the output goes
-- straight into age and is applied by scripts/restore.sh on a server that may not have the roles yet.
--
-- Why not `pg_dumpall --globals-only`: it also dumps the bootstrap superuser with its password hash and
-- would overwrite the attributes of a role that already exists on the target. This script covers only
-- the roles that are neither superusers nor built-in (pg_*): helpdesk_api, helpdesk_worker and
-- helpdesk_migrator. Every statement is guarded, so applying it twice, or on a server that already has a
-- role, creates what is missing and changes nothing that exists (a restore never resets a live password).
--
-- The password hashes come from pg_authid, so the connecting login must be a superuser (the backup
-- service's PGUSER is). The output therefore holds secrets: it must only ever be written through age.
-- Not carried: ALTER ROLE ... SET defaults (none exist today) and the membership grantor (restore uses
-- the restoring login).

SELECT '-- helpdesk roles, written by infra/backup/globals.sql';

-- 1. The roles, with their attributes and, when set, the stored (hashed) password.
SELECT format(
  $stmt$DO $do$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = %1$L) THEN CREATE ROLE %1$I WITH %2$s; END IF; END $do$;$stmt$,
  r.rolname,
  concat_ws(' ',
    CASE WHEN r.rolcanlogin THEN 'LOGIN' ELSE 'NOLOGIN' END,
    'NOSUPERUSER',
    CASE WHEN r.rolinherit THEN 'INHERIT' ELSE 'NOINHERIT' END,
    CASE WHEN r.rolcreaterole THEN 'CREATEROLE' ELSE 'NOCREATEROLE' END,
    CASE WHEN r.rolcreatedb THEN 'CREATEDB' ELSE 'NOCREATEDB' END,
    CASE WHEN r.rolreplication THEN 'REPLICATION' ELSE 'NOREPLICATION' END,
    CASE WHEN r.rolbypassrls THEN 'BYPASSRLS' ELSE 'NOBYPASSRLS' END,
    'CONNECTION LIMIT ' || r.rolconnlimit,
    CASE WHEN a.rolpassword IS NOT NULL THEN format('PASSWORD %L', a.rolpassword) END,
    CASE WHEN a.rolvaliduntil IS NOT NULL THEN format('VALID UNTIL %L', a.rolvaliduntil) END))
FROM pg_roles r
JOIN pg_authid a ON a.oid = r.oid
WHERE NOT r.rolsuper AND r.rolname !~ '^pg_'
ORDER BY r.rolname;

-- 2. Memberships between those roles (for example the migrator's admin right over the app roles, which
--    PostgreSQL records when a CREATEROLE login creates a role). Written after all the roles exist.
--    The three options are booleans, and format('%s') prints a boolean as t or f, which GRANT rejects
--    (it accepts only OPTION, TRUE or FALSE). So they are written with upper(bool::text) = TRUE or FALSE.
SELECT format(
  $stmt$DO $do$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = %1$L) AND EXISTS (SELECT FROM pg_roles WHERE rolname = %2$L) THEN GRANT %1$I TO %2$I WITH ADMIN %3$s, INHERIT %4$s, SET %5$s; END IF; END $do$;$stmt$,
  g.rolname, m.rolname,
  upper(am.admin_option::text), upper(am.inherit_option::text), upper(am.set_option::text))
FROM pg_auth_members am
JOIN pg_roles g ON g.oid = am.roleid
JOIN pg_roles m ON m.oid = am.member
WHERE NOT g.rolsuper AND NOT m.rolsuper AND g.rolname !~ '^pg_' AND m.rolname !~ '^pg_'
ORDER BY g.rolname, m.rolname;

SELECT '-- end of helpdesk roles';
