// Migration runner (ARCH-01a, ADR 0002). Applies packages/db/migrations/NNNN_<slug>.sql in order.
// The SQL files are the source of truth for the database; RLS never depends on an ORM feature.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { ROLES } from './roles.ts';

const MIGRATIONS_DIR = fileURLToPath(new URL('../migrations/', import.meta.url));
/** Up migrations only; `NNNN_<slug>.down.sql` files are run by hand to roll back. */
const UP_FILE = /^(\d{4}_[a-z0-9-]+)\.sql$/;
/** Arbitrary constant: every runner takes this advisory lock, so two never migrate one database at once. */
const LOCK_KEY = 4_107_011;

/** One migration file: its name without `.sql`, its SQL and a checksum of that SQL. */
interface Migration {
  readonly name: string;
  readonly sql: string;
  readonly checksum: string;
}

async function readMigrations(): Promise<Migration[]> {
  const files = (await readdir(MIGRATIONS_DIR)).filter((f) => UP_FILE.test(f)).sort();
  const migrations: Migration[] = [];
  for (const file of files) {
    // Line endings are normalised so a checkout on another OS does not change the checksum.
    const sql = (await readFile(`${MIGRATIONS_DIR}/${file}`, 'utf8')).replaceAll('\r\n', '\n');
    migrations.push({
      name: file.replace(/\.sql$/, ''),
      sql,
      checksum: createHash('sha256').update(sql).digest('hex'),
    });
  }
  const numbers = migrations.map((m) => m.name.slice(0, 4));
  if (new Set(numbers).size !== numbers.length) {
    throw new Error('Two migrations share a number; renumber the newer one.');
  }
  return migrations;
}

/**
 * Applies every pending migration (schema, roles and RLS policies) to the database.
 * Safe to run twice and safe to run from two processes at once: an advisory lock serialises
 * runners, each migration runs in its own transaction, and applied migrations are skipped.
 *
 * Connect as the migrator (the role that will own the tables), never as an app role.
 * The login must also be neither a superuser nor BYPASSRLS (INFRA-04, ADR 0002): such a login skips
 * row security even on forced tables, so a migration that only works for it would pass here and fail on
 * the first real tenant. There is deliberately no option, argument or environment variable that turns
 * this off; a test fixture that drifts back to a superuser simply cannot migrate.
 * @throws if the connection is an app role, if it is a superuser or has BYPASSRLS (message starts
 *   "Migration login must not bypass row-level security"; nothing has been created at that point),
 *   or if an applied migration file was edited afterwards.
 */
export async function migrate(connectionString: string): Promise<void> {
  const migrations = await readMigrations();
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    const who = await client.query<{ current_user: string }>('SELECT current_user');
    const currentUser = who.rows[0]?.current_user ?? '';
    if (currentUser === ROLES.api || currentUser === ROLES.worker) {
      throw new Error(
        `Refusing to migrate as ${currentUser}: the app roles must never own a table (ADR 0002).`,
      );
    }
    // Refuse before the advisory lock and before `schema_migration` exists, so a refused run applies
    // nothing and leaves nothing behind. Both flags come from the catalog row of the session's own login.
    const privileges = await client.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
      'SELECT rolsuper, rolbypassrls FROM pg_catalog.pg_roles WHERE rolname = current_user',
    );
    const login = privileges.rows[0];
    if (!login || login.rolsuper || login.rolbypassrls) {
      const reason = !login
        ? 'its role was not found in pg_roles'
        : login.rolsuper
          ? 'it is a superuser'
          : 'it has BYPASSRLS';
      throw new Error(
        `Migration login must not bypass row-level security: ${currentUser} is refused because ${reason}. ` +
          'Connect as the owner login (NOSUPERUSER NOBYPASSRLS), see ADR 0002.',
      );
    }
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    try {
      // No grant to the app roles: only the migrator reads or writes this table.
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migration (
          name text PRIMARY KEY,
          checksum text NOT NULL,
          applied_at timestamptz NOT NULL DEFAULT now()
        )`);
      const applied = await client.query<{ name: string; checksum: string }>(
        'SELECT name, checksum FROM public.schema_migration',
      );
      const appliedChecksums = new Map(applied.rows.map((r) => [r.name, r.checksum]));

      for (const migration of migrations) {
        const appliedChecksum = appliedChecksums.get(migration.name);
        if (appliedChecksum !== undefined) {
          if (appliedChecksum !== migration.checksum) {
            throw new Error(
              `Migration ${migration.name} was edited after it was applied. Migrations are never edited after merge; add a new one.`,
            );
          }
          continue;
        }
        await client.query('BEGIN');
        try {
          await client.query(migration.sql);
          await client.query(
            'INSERT INTO public.schema_migration (name, checksum) VALUES ($1, $2)',
            [migration.name, migration.checksum],
          );
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          const reason = error instanceof Error ? error.message : String(error);
          throw new Error(`Migration ${migration.name} failed and was rolled back: ${reason}`, {
            cause: error,
          });
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
    }
  } finally {
    await client.end();
  }
}
