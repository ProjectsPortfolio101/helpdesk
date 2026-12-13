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
   * @throws whatever Postgres raises, for example 42501 when a privilege is refused.
   */
  query<Row extends Record<string, unknown>>(sql: string, params?: unknown[]): Promise<Row[]>;
}

/** Two workspaces, each with at least one row in every tenant-owned table. */
export interface TwoTenants {
  readonly a: TenantHandle;
  readonly b: TenantHandle;
}

/**
 * Seeds tenants A and B (one row each in every tenant table, same people and addresses on both
 * sides, the hardest case for a leak test) and returns handles for them.
 *
 * Call it once per test, after `stack.reset()`; calling it twice without a reset fails on the
 * second call because the seed uses fixed unique values.
 */
export async function twoTenants(stack: TestStack): Promise<TwoTenants> {
  const { tenantA, tenantB } = await seedTwoTenants(stack.adminUrl);
  const handle = (id: string): TenantHandle => ({
    id,
    async query<Row extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
      // Log in as the app role itself, so nothing here can borrow a privilege the app lacks.
      const client = new pg.Client({ connectionString: stack.appUrl });
      await client.connect();
      try {
        await client.query('BEGIN');
        try {
          await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [id]);
          const result = await client.query<Row>(sql, params);
          return result.rows;
        } finally {
          await client.query('ROLLBACK');
        }
      } finally {
        await client.end();
      }
    },
  });
  return { a: handle(tenantA), b: handle(tenantB) };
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
