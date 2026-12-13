// The two-tenant leak helper: two seeded workspaces, queries as the app role in either one, and an
// assertion that one tenant sees nothing of the other's rows. Serves INFRA-03; ADR 0002; CLAUDE.md
// rule 4 ("every story that touches tenant data includes a cross-tenant leak test").
import pg from 'pg';
import { seedTwoTenants } from '@helpdesk/db/seed';
import type { TestStack } from '../containers/stack';

/** One seeded workspace. */
export interface TenantHandle {
  /** The tenant's UUID, as stored in every `tenant_id` column. */
  readonly id: string;
  /**
   * Runs `sql` as the app role with `app.tenant_id` set to this tenant for one transaction, then
   * rolls back, so a test can read (or try to write) exactly as the application would. Pass
   * no WHERE clause on purpose: the database, not the query, must do the filtering.
   *
   * The handle keeps one app-role connection and reuses it (INFRA-15), but every call is its own
   * transaction with the tenant set inside it, so nothing carries over to the next call. Calls on one
   * handle run one after another, in the order made, even if the caller does not await each one.
   * @throws whatever Postgres raises, for example 42501 when a privilege is refused. The failed
   * transaction is rolled back and the next call works.
   */
  query<Row extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<Row[]>;
  /**
   * Closes this handle's connection. Optional: `stack.reset()` and `stack.stop()` close it anyway. A
   * later `query` opens a new connection.
   */
  close(): Promise<void>;
}

/** Two workspaces, each with at least one row in every tenant-owned table. */
export interface TwoTenants {
  readonly a: TenantHandle;
  readonly b: TenantHandle;
}

/**
 * Builds a handle that logs in as the app role (so nothing here can borrow a privilege the app
 * lacks) and keeps one connection for all its queries. Connecting per query cost 164 connections for
 * one pass over the tenant tables and timed out on CI.
 */
function createHandle(stack: TestStack, id: string): TenantHandle {
  let client: pg.Client | undefined;
  // Calls are chained, so two un-awaited calls cannot interleave their BEGIN and ROLLBACK on the one
  // connection; interleaving would let one query run inside the other's transaction.
  let queue: Promise<unknown> = Promise.resolve();

  /** Ends and forgets a connection we no longer trust; never throws. */
  const discard = async (broken: pg.Client): Promise<void> => {
    if (client === broken) client = undefined;
    await broken.end().catch(() => undefined);
  };

  const connection = async (): Promise<pg.Client> => {
    if (client) return client;
    const fresh = new pg.Client({ connectionString: stack.appUrl });
    // An idle connection the server drops raises 'error'; without a listener that would crash the
    // worker. Forget it so the next query connects again.
    fresh.on('error', () => {
      if (client === fresh) client = undefined;
    });
    await fresh.connect();
    client = fresh;
    stack.registerCleanup(close);
    return fresh;
  };

  const run = async <Row extends Record<string, unknown>>(
    sql: string,
    params: unknown[],
  ): Promise<Row[]> => {
    const conn = await connection();
    try {
      await conn.query('BEGIN');
    } catch (error) {
      await discard(conn);
      throw error;
    }
    try {
      // `true` makes the setting local to this transaction: ROLLBACK removes it, so the next query on
      // this connection starts with no tenant until it sets its own.
      await conn.query(`SELECT set_config('app.tenant_id', $1, true)`, [id]);
      return (await conn.query<Row>(sql, params)).rows;
    } finally {
      try {
        await conn.query('ROLLBACK');
      } catch {
        // A connection that cannot roll back is not reused, so no state can leak through it.
        await discard(conn);
      }
    }
  };

  async function close(): Promise<void> {
    await queue;
    const open = client;
    client = undefined;
    await open?.end().catch(() => undefined);
  }

  return {
    id,
    query<Row extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const result = queue.then(() => run<Row>(sql, params));
      queue = result.catch(() => undefined);
      return result;
    },
    close,
  };
}

/**
 * Seeds tenants A and B (one row each in every tenant table, same people and addresses on both
 * sides, the hardest case for a leak test) and returns handles for them.
 *
 * Call it once per test, after `stack.reset()`; calling it twice without a reset fails on the
 * second call because the seed uses fixed unique values. Each handle opens at most one app-role
 * connection, on its first query, and `stack.reset()` or `stack.stop()` closes it.
 */
export async function twoTenants(stack: TestStack): Promise<TwoTenants> {
  const { tenantA, tenantB } = await seedTwoTenants(stack.adminUrl);
  return { a: createHandle(stack, tenantA), b: createHandle(stack, tenantB) };
}

/** Which table to check and who owns the rows. */
export interface LeakCheck {
  /** Table in the public schema; must have a `tenant_id` column. */
  readonly table: string;
  /** The tenant whose rows must stay hidden. */
  readonly owner: TenantHandle;
  /** The tenant that must see none of them. */
  readonly intruder: TenantHandle;
}

/**
 * Asserts that, as the app role in the intruder's context and with no WHERE clause, a table returns
 * none of the owner's rows and only the intruder's own.
 *
 * It also checks the owner really has rows there, as the owner: a leak test that passes on an
 * empty table proves nothing, so an empty table fails this check too.
 *
 * @throws Error naming the table and the tenants when it leaks, or when the owner has no row.
 */
export async function expectNoCrossTenantRows(check: LeakCheck): Promise<void> {
  const table = pg.escapeIdentifier(check.table);
  const sql = `SELECT tenant_id::text AS tenant_id FROM public.${table}`;
  const ownerRows = await check.owner.query<{ tenant_id: string }>(sql);
  if (ownerRows.length === 0) {
    throw new Error(
      `${check.table}: tenant ${check.owner.id} has no row, so this check would prove nothing; seed one.`,
    );
  }
  const seen = await check.intruder.query<{ tenant_id: string }>(sql);
  const foreign = seen.filter((row) => row.tenant_id !== check.intruder.id);
  if (foreign.length > 0) {
    throw new Error(
      `${check.table}: tenant ${check.intruder.id} can read ${foreign.length} row(s) of another tenant ` +
        `(${[...new Set(foreign.map((r) => r.tenant_id))].join(', ')}). Row-level security is not holding.`,
    );
  }
}
