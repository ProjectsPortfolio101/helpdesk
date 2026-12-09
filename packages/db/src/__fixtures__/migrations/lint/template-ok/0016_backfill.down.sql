-- Down for 0016_backfill. Leaves 'en' on the backfilled tickets (see the up file's header).
DELETE FROM schema_migration WHERE name = '0016_backfill';
