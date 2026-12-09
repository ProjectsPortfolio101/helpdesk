// The process-wide connection pool and Drizzle instance (ARCH-01a, ADR 0002).
// One pool per process: apps/api connects as helpdesk_api, apps/worker as helpdesk_worker.
// Nothing here reads process.env: each app passes its parsed config once at start-up.
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

/** What an app passes to {@link connectDatabase}. */
export interface DatabaseConfig {
  /** Connection string of an app role (ROLES.api or ROLES.worker). Never the migrator. */
  readonly connectionString: string;
  /** Pool size; defaults to node-postgres' 10. */
  readonly maxConnections?: number;
}

/** The Drizzle database type used across the repo. Query it only through `withTenant`. */
export type Database = NodePgDatabase;

let pool: pg.Pool | undefined;
let database: Database | undefined;

/**
 * Opens the pool and proves the connection cannot bypass row-level security.
 * Call once at process start, before the first `withTenant`.
 * @throws if called twice, or if the role is a superuser, has BYPASSRLS, owns (or is a member
 * of a role that owns) a table, or is a member of any role at all. An app that could skip RLS
 * must not start (CLAUDE.md rule 4).
 */
export async function connectDatabase(config: DatabaseConfig): Promise<void> {
  if (pool) throw new Error('connectDatabase was already called; one pool per process.');
  const candidate = new pg.Pool({
    connectionString: config.connectionString,
    ...(config.maxConnections === undefined ? {} : { max: config.maxConnections }),
  });
  try {
    const { rows } = await candidate.query<{
      role: string;
      rolsuper: boolean;
      rolbypassrls: boolean;
      owns_table: boolean;
      has_membership: boolean;
    }>(`
      SELECT r.rolname AS role, r.rolsuper, r.rolbypassrls,
             EXISTS (
               SELECT 1 FROM pg_tables t
               WHERE t.schemaname = 'public' AND pg_has_role(current_user, t.tableowner, 'MEMBER')
             ) AS owns_table,
             EXISTS (
               SELECT 1 FROM pg_auth_members m WHERE m.member = r.oid
             ) AS has_membership
      FROM pg_roles r
      WHERE r.rolname = current_user`);
    const role = rows[0];
    // Any membership is refused, not only a privileged one: SET ROLE to a granted role reaches
    // whatever that role can do (superuser, BYPASSRLS, table owner), now or after a later GRANT.
    if (!role || role.rolsuper || role.rolbypassrls || role.owns_table || role.has_membership) {
      throw new Error(
        `Refusing to connect as ${role?.role ?? 'an unknown role'}: it can bypass row-level security ` +
          '(superuser, BYPASSRLS, table owner or member of another role). Connect as an app role (ADR 0002).',
      );
    }
  } catch (error) {
    await candidate.end();
    throw error;
  }
  pool = candidate;
  database = drizzle({ client: candidate });
}

/**
 * The Drizzle instance on the process pool. Application code does not call this: it uses
 * `withTenant`, the only way to reach tenant data.
 * @throws if `connectDatabase` has not completed.
 */
export function getDatabase(): Database {
  if (!database) throw new Error('Database is not connected; call connectDatabase() at start-up.');
  return database;
}

/** Closes the pool (graceful shutdown and test teardown). Safe to call when not connected. */
export async function closeDatabase(): Promise<void> {
  const closing = pool;
  pool = undefined;
  database = undefined;
  await closing?.end();
}
