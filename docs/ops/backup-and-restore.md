# Backup and restore

This page is for the operator of the local stack. It explains the nightly Postgres backup, the files
it writes, and how to restore one. The backup covers the Postgres database only. Valkey and SeaweedFS
have no scheduled backup yet (see `infra/README.md`).

## How the nightly backup works

The `backup` service in `docker-compose.yml` runs a backup every night at 02:00, in the time zone set by
`BACKUP_TZ` (Europe/London in `.env.example`). You do not need to start it. To take one now, run:

```text
scripts/backup.sh
```

The script prints the full path of the new `.dump.age` file. It needs only Docker.

Each backup is encrypted with `age`, using the public key in `BACKUP_AGE_RECIPIENT`. The private key
is never stored with the backups. Plain, unencrypted data never touches the disk.

The backup service deletes old backups after `BACKUP_RETENTION_DAYS` days (14 by default).

## What each backup writes

Each backup writes two files into the backup folder (`BACKUP_DIR`, `./.backups` by default). They share
the same name, apart from the ending, and a time stamp in UTC:

| File | What it holds |
| --- | --- |
| `helpdesk-<database>-<time stamp>.dump.age` | The database: tables, data, owners and grants. |
| `helpdesk-<database>-<time stamp>.globals.sql.age` | The application roles: `helpdesk_api`, `helpdesk_worker` and `helpdesk_migrator`, with their settings and password hashes. |

Both files are encrypted. You cannot read a role name from the backup folder without the private key.
Retention applies to both files in the same way.

The roles file is written first. A backup that has data but no roles file is never left in the folder.

## How to restore

Restore into a new, empty database. Never restore into the live database. The restore script refuses to
run in either of these cases:

- The database name is the live database (`POSTGRES_DB`).
- The target database already has tables, views or sequences.

1. Create the new, empty database on the server you are restoring to.
2. Set the path to the private key. The key file must be outside the repository. The example in
   `.env.example` is `~/.config/helpdesk/backup-age.key`.
3. Run the restore with the path to the `.dump.age` file and the database URL:

   ```text
   BACKUP_AGE_IDENTITY_FILE=~/.config/helpdesk/backup-age.key scripts/restore.sh <backup file> <database URL>
   ```

   Replace `<backup file>` with the `.dump.age` path and `<database URL>` with the URL of the new
   database, for example `postgres://<user>:<password>@127.0.0.1:5432/<new database>`.

The restore script reads the roles file beside the backup file, which has the same name with
`.globals.sql.age` in place of `.dump.age`. It creates only the roles that are missing. It never changes a role
that already exists. Then it restores the data with its owners and grants. The roles are applied in their own
transaction, before the data. The data restore runs in one transaction, so a failure leaves no half-restored
data, but the roles that were created stay.

If the data restore fails, fix the cause and run the same restore again on the same new, empty database. The
roles that already exist are skipped.

If the roles file is not beside the backup, the script prints a warning. The roles that the backup
needs must then already exist on the target server. Create them by hand first.

## Backups taken before INFRA-04

Backups taken before INFRA-04 have no roles file. Their grants name roles that a new server may not
have. Create `helpdesk_api`, `helpdesk_worker` and `helpdesk_migrator` by hand on the target server before
you restore one of these backups. Set their passwords from your environment, as described in
[database roles](database-roles.md).

The bootstrap superuser (`POSTGRES_USER`) must also exist on the target if any object is owned by it.

## What INFRA-04 changed

- Each backup now writes a second, encrypted roles file beside the data file.
- The restore creates the missing roles before it restores the data, and it keeps the owners and
  grants. Before INFRA-04 it left out the grants, so the application roles could not read the restored
  tables.
- The restore still refuses the live database and any database that already has objects.

Not carried over: the default settings set with `ALTER ROLE ... SET` (none exist today), and the
grantor of each role membership. The restoring login becomes the grantor.

After this change, rebuild the backup image once so that the new scripts run:

```text
docker compose up -d --build backup
```
