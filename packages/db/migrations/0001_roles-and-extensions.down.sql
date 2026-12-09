-- Down for 0001_roles-and-extensions. Run only after every later migration is rolled back.
-- The roles helpdesk_api and helpdesk_worker are left in place on purpose: roles are cluster-wide
-- and another database on the same server may still use them. Drop them by hand if the server is
-- being retired.
DROP FUNCTION IF EXISTS set_updated_at();
DROP EXTENSION IF EXISTS pg_trgm;
REVOKE USAGE ON SCHEMA public FROM helpdesk_api, helpdesk_worker;
DELETE FROM schema_migration WHERE name = '0001_roles-and-extensions';
