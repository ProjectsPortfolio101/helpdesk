// Test helper for ARCH-01a and INFRA-04: one pinned Postgres 18 container per test file, a fresh empty
// database per test, migrated the way production migrates (as a non-superuser owner, ADR 0002).
// Fixture only; imported by the *.integration.test.ts files in packages/db.
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';

/** Postgres 18 pinned by tag and digest (CLAUDE.md: pinned images; Renovate bumps it). */
export const POSTGRES_IMAGE =
  'postgres:18-alpine@sha256:4239b4eefbca93fc6c8acc998198c6fdccfdf74d1c05f4aebf882998bdc01411';

/**
 * The production-shape owner (INFRA-04, ADR 0002 and the G4 migrator runbook): a login that is not a
 * superuser, has no BYPASSRLS, can create roles (migration 0001 creates the two app roles) and owns
 * the database and so every table. The same name and attributes as `scripts/db-setup.sh` gives the
 * local stack. `packages/testing/src/containers/stack.ts` carries a copy of this set-up: the two
 * fixtures cannot share code, because `@helpdesk/testing` depends on `@helpdesk/db` (INFRA-04, C2).
 */
export const OWNER_ROLE = 'helpdesk_migrator';
/** Test-only password of the owner and the app roles; the container lives for one run on localhost. */
export const TEST_PASSWORD = 'helpdesk-test-only';

let counter = 0;

/** A started container plus a factory for empty databases on it. */
export interface TestPostgres {
  /**
   * The running container, for a test that must run a client tool inside it (for example `psql -f`,
   * to apply a script with psql's own client-side behaviour). Use `createDatabase()` for data.
   */
  readonly container: StartedPostgreSqlContainer;
  /**
   * Creates a new empty database owned by {@link OWNER_ROLE} and returns its connection string. The
   * string is the container superuser's: for setup, planting rows and reading back only. It never
   * runs a migration and code under test never uses it.
   */
  createDatabase(): Promise<string>;
  /** The same database as `url`, reached as the owner. This is the only login that may migrate. */
  ownerUrl(url: string): string;
  /** The same database as `url`, reached as `helpdesk_api`. Works after {@link migrateDatabase}. */
  appUrl(url: string): string;
  /**
   * Applies every migration to `url` as the owner (never as the superuser), then gives the app roles
   * a password so `appUrl` can log in. The migrations create the roles without one (ADR 0002).
   */
  migrateDatabase(url: string): Promise<void>;
  stop(): Promise<void>;
}

/** Builds a connection string for `user` on the same server and database as `url`. */
function urlAs(url: string, user: string): string {
  const u = new URL(url);
  u.username = user;
  u.password = TEST_PASSWORD;
  return u.toString();
}

/**
 * Starts the pinned Postgres 18 container and creates the production-shape owner on it. Call once
 * per file in `beforeAll`. Each `createDatabase()` gives a test its own empty database, so tests
 * share no state or order.
 */
export async function startPostgres(): Promise<TestPostgres> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    POSTGRES_IMAGE,
  ).start();
  const admin = container.getConnectionUri();
  await withClient(admin, async (c) => {
    await c.query(
      `CREATE ROLE ${OWNER_ROLE} LOGIN PASSWORD ${c.escapeLiteral(TEST_PASSWORD)} NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB`,
    );
  });
  return {
    container,
    async createDatabase() {
      const name = `arch01a_${process.pid}_${counter++}`;
      await withClient(admin, async (c) => {
        await c.query(`CREATE DATABASE ${name} OWNER ${OWNER_ROLE}`);
      });
      const url = new URL(admin);
      url.pathname = `/${name}`;
      return url.toString();
    },
    ownerUrl: (url) => urlAs(url, OWNER_ROLE),
    appUrl: (url) => urlAs(url, ROLES.api),
    async migrateDatabase(url) {
      await migrate(urlAs(url, OWNER_ROLE));
      await withClient(url, async (c) => {
        for (const role of [ROLES.api, ROLES.worker]) {
          await c.query(
            `ALTER ROLE ${c.escapeIdentifier(role)} PASSWORD ${c.escapeLiteral(TEST_PASSWORD)}`,
          );
        }
      });
    },
    async stop() {
      await container.stop();
    },
  };
}

/** Runs `fn` with a client connected with `connectionString`, always closing it. */
export async function withClient<T>(
  connectionString: string,
  fn: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client({ connectionString });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

/**
 * Runs `fn` inside a transaction acting as `role` (SET LOCAL ROLE), with `app.tenant_id` set to
 * `tenantId` for that transaction only, or left unset when `tenantId` is undefined.
 * Always rolls back, so nothing persists.
 */
export async function asRole<T>(
  connectionString: string,
  role: string,
  tenantId: string | undefined,
  fn: (client: pg.Client) => Promise<T>,
): Promise<T> {
  return withClient(connectionString, async (client) => {
    await client.query('BEGIN');
    try {
      await client.query(`SET LOCAL ROLE ${client.escapeIdentifier(role)}`);
      if (tenantId !== undefined) {
        await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [tenantId]);
      }
      return await fn(client);
    } finally {
      await client.query('ROLLBACK');
    }
  });
}

/** Quotes a table name for use in SQL (public schema). */
export function table(client: pg.Client, name: string): string {
  return `public.${client.escapeIdentifier(name)}`;
}
