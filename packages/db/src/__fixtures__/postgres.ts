// Test helper for ARCH-01a: one pinned Postgres 18 container per test file, a fresh empty database per test.
// Fixture only; imported by the *.integration.test.ts files in packages/db.
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';

/** Postgres 18 pinned by tag and digest (CLAUDE.md: pinned images; Renovate bumps it). */
export const POSTGRES_IMAGE =
  'postgres:18-alpine@sha256:4239b4eefbca93fc6c8acc998198c6fdccfdf74d1c05f4aebf882998bdc01411';

let counter = 0;

/** A started container plus a factory for empty databases on it. */
export interface TestPostgres {
  /** Creates a new empty database and returns its connection string (superuser; for setup and assertions). */
  createDatabase(): Promise<string>;
  stop(): Promise<void>;
}

/**
 * Starts the pinned Postgres 18 container. Call once per file in `beforeAll`.
 * Each `createDatabase()` gives a test its own empty database, so tests share no state or order.
 */
export async function startPostgres(): Promise<TestPostgres> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(
    POSTGRES_IMAGE,
  ).start();
  const admin = container.getConnectionUri();
  return {
    async createDatabase() {
      const name = `arch01a_${process.pid}_${counter++}`;
      const client = new pg.Client({ connectionString: admin });
      await client.connect();
      try {
        await client.query(`CREATE DATABASE ${name}`);
      } finally {
        await client.end();
      }
      const url = new URL(admin);
      url.pathname = `/${name}`;
      return url.toString();
    },
    async stop() {
      await container.stop();
    },
  };
}

/** Runs `fn` with a connected superuser client, always closing it. */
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
