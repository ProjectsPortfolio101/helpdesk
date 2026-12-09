-- Migration 0001_roles-and-extensions (ARCH-01a, ADR 0002).
-- Phase: expand. Reversible: yes, 0001_roles-and-extensions.down.sql (the roles stay; see that file).
--
-- Creates the two roles the application runs as, and the shared helpers every later migration uses.
-- The role that runs migrations (the "migrator") owns every table. It is never one of these roles.

-- helpdesk_api (apps/api) and helpdesk_worker (apps/worker): what they protect and why.
--   NOSUPERUSER and NOBYPASSRLS: a superuser or BYPASSRLS role skips every tenant policy.
--   NOINHERIT and no memberships: they can never act as the table owner.
--   LOGIN with no password: password login is impossible until operations sets one outside the repo
--   (ALTER ROLE ... PASSWORD from the environment). No secret ever sits in a migration.
-- Roles are cluster-wide, so this block is safe to run in a second database on the same server.
DO $$
DECLARE
  app_role text;
  granted_role text;
  grantor_role text;
BEGIN
  FOREACH app_role IN ARRAY ARRAY['helpdesk_api', 'helpdesk_worker'] LOOP
    BEGIN
      EXECUTE format(
        'CREATE ROLE %I LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT',
        app_role);
    EXCEPTION WHEN duplicate_object THEN
      NULL; -- already created by an earlier run or another database
    END;
    -- A role that already existed may carry unsafe attributes: remove them.
    IF EXISTS (
      SELECT 1 FROM pg_roles
      WHERE rolname = app_role
        AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole OR rolreplication OR rolinherit)
    ) THEN
      EXECUTE format(
        'ALTER ROLE %I NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT',
        app_role);
    END IF;
    -- A role that already existed may also be a member of other roles (roles are cluster-wide, so
    -- someone may have granted one). Membership lets the role SET ROLE to whatever it was granted,
    -- for example a BYPASSRLS role or the table owner, so every membership is revoked. Each grant
    -- is revoked as its recorded grantor (PostgreSQL 16+ keys grants by grantor). Idempotent: a
    -- second run finds no rows. connectDatabase() refuses any membership as a second line.
    FOR granted_role, grantor_role IN
      SELECT g.rolname, gr.rolname
        FROM pg_auth_members m
        JOIN pg_roles g ON g.oid = m.roleid
        JOIN pg_roles gr ON gr.oid = m.grantor
        JOIN pg_roles r ON r.oid = m.member
       WHERE r.rolname = app_role
    LOOP
      EXECUTE format('REVOKE %I FROM %I GRANTED BY %I CASCADE', granted_role, app_role, grantor_role);
    END LOOP;
    -- Fail the migration, rather than leave an unsafe role behind, if any grant could not be removed.
    IF EXISTS (
      SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member WHERE r.rolname = app_role
    ) THEN
      RAISE EXCEPTION 'Role % is still a member of another role; revoke it by hand (ADR 0002).', app_role;
    END IF;
  END LOOP;
END $$;

-- Only the migrator creates objects. The app roles may use the schema, nothing more.
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO helpdesk_api, helpdesk_worker;

-- pg_trgm: fuzzy matching for search (ADR 0001). A trusted extension, so no superuser is needed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- set_updated_at(): keeps updated_at truthful on every UPDATE, whatever code path wrote the row.
-- The ticket ETag (If-Match, PRD section 15) is updated_at, so it must change on every write:
-- the value is strictly greater than the old one even when two writes share a clock tick.
-- Application code never sets updated_at.
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.updated_at := greatest(now(), OLD.updated_at + interval '1 microsecond');
  RETURN NEW;
END $$;
