-- Down for 0002_tenancy. Destroys every tenant and its settings. Run after 0003 and later are rolled back.
DROP TABLE IF EXISTS tenant_settings;
DROP TABLE IF EXISTS tenant;
DELETE FROM schema_migration WHERE name = '0002_tenancy';
