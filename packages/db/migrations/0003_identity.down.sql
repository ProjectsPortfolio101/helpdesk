-- Down for 0003_identity. Destroys people, groups and organizations. Run after 0004 and later are rolled back.
DROP TABLE IF EXISTS group_membership;
DROP TABLE IF EXISTS "group";
DROP TABLE IF EXISTS "user";
DROP TABLE IF EXISTS organization_domain;
DROP TABLE IF EXISTS organization;
DELETE FROM schema_migration WHERE name = '0003_identity';
