-- Down for 0016_backfill. Leaves 'en' on the backfilled tickets (see the up file's header).
SET LOCAL row_security = off; -- guard: a filtered statement raises 42501
DELETE FROM schema_migration WHERE name = '0016_backfill';
