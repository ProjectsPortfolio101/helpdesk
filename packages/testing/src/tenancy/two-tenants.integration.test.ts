// Integration tests for the two-tenant leak helper (tenancy/two-tenants.ts). Story: INFRA-03
// ("the two-tenant helper: two workspaces with a row each, for leak tests"). Needs Docker.
//
// The helper must be able to FAIL: the last tests build a table that leaks on purpose and check that
// the helper reports it. A leak helper that cannot fail would make every later leak test pass for free.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { TENANT_TABLES } from '@helpdesk/db/tables';
import { startStack, type TestStack } from '../containers/stack';
import { expectNoCrossTenantRows, twoTenants } from './two-tenants';

let stack: TestStack;

beforeAll(async () => {
  stack = await startStack();
}, 240_000);
beforeEach(async () => {
  await stack.reset();
});
afterEach(async () => {
  // The leak fixtures below are created on purpose; remove them even when their test failed.
  await admin(
    'DROP TABLE IF EXISTS public.leaky_fixture, public.open_policy_fixture, public.empty_fixture',
  );
});
afterAll(async () => {
  await stack?.stop();
});

/** Runs SQL as the superuser, for setup and for reading the truth around RLS. */
async function admin<Row extends object>(sql: string): Promise<Row[]> {
  const client = new pg.Client({ connectionString: stack.adminUrl });
  await client.connect();
  try {
    return (await client.query<Row>(sql)).rows;
  } finally {
    await client.end();
  }
}

describe('@INFRA-03 tenancy/two-tenants.ts: two workspaces with a row each', () => {
  it('@unit twoTenants gives two different tenants, each with a row in every tenant table', async () => {
    const { a, b } = await twoTenants(stack);

    expect(a.id).not.toBe(b.id);
    for (const table of TENANT_TABLES) {
      const rows = await admin<{ tenant_id: string }>(
        `SELECT DISTINCT tenant_id::text FROM public."${table}" ORDER BY 1`,
      );
      expect(rows.map((r) => r.tenant_id).sort(), table).toEqual([a.id, b.id].sort());
    }
  });

  it('@unit query runs as the app role inside the tenant: tenant A sees only its own tickets, with no WHERE', async () => {
    const { a, b } = await twoTenants(stack);

    const seenByA = await a.query<{ tenant_id: string }>(
      'SELECT tenant_id::text FROM public.ticket',
    );
    const seenByB = await b.query<{ tenant_id: string }>(
      'SELECT tenant_id::text FROM public.ticket',
    );

    expect(seenByA.length).toBeGreaterThan(0);
    expect(new Set(seenByA.map((r) => r.tenant_id))).toEqual(new Set([a.id]));
    expect(new Set(seenByB.map((r) => r.tenant_id))).toEqual(new Set([b.id]));
  });

  it('@unit query acts as helpdesk_api, never as a superuser', async () => {
    const { a } = await twoTenants(stack);

    const [who] = await a.query<{ u: string; super: boolean }>(
      `SELECT current_user AS u, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS super`,
    );

    expect(who).toEqual({ u: 'helpdesk_api', super: false });
  });

  it('@unit query rolls back: a write made through it does not persist', async () => {
    const { a } = await twoTenants(stack);
    const before = await admin<{ n: string }>('SELECT count(*)::text AS n FROM public.kb_feedback');

    await a.query('DELETE FROM public.kb_feedback');

    const after = await admin<{ n: string }>('SELECT count(*)::text AS n FROM public.kb_feedback');
    expect(after[0]?.n).toBe(before[0]?.n);
  });

  it('@unit expectNoCrossTenantRows passes for every tenant table when RLS holds, in both directions', async () => {
    const { a, b } = await twoTenants(stack);

    for (const table of TENANT_TABLES) {
      await expectNoCrossTenantRows({ table, owner: a, intruder: b });
      await expectNoCrossTenantRows({ table, owner: b, intruder: a });
    }
  });

  it('@unit expectNoCrossTenantRows fails on a table with no row-level security, naming the table', async () => {
    const { a, b } = await twoTenants(stack);
    await admin(
      `CREATE TABLE public.leaky_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
    );
    await admin(`GRANT SELECT ON public.leaky_fixture TO helpdesk_api`);
    await admin(`INSERT INTO public.leaky_fixture (tenant_id) VALUES ('${a.id}'), ('${b.id}')`);

    await expect(
      expectNoCrossTenantRows({ table: 'leaky_fixture', owner: a, intruder: b }),
    ).rejects.toThrow(/leaky_fixture.*can read 1 row\(s\) of another tenant/);
  });

  it('@unit expectNoCrossTenantRows fails on a policy that lets everyone in', async () => {
    const { a, b } = await twoTenants(stack);
    await admin(
      `CREATE TABLE public.open_policy_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
    );
    await admin(`ALTER TABLE public.open_policy_fixture ENABLE ROW LEVEL SECURITY`);
    await admin(`ALTER TABLE public.open_policy_fixture FORCE ROW LEVEL SECURITY`);
    await admin(`CREATE POLICY open ON public.open_policy_fixture USING (true)`);
    await admin(`GRANT SELECT ON public.open_policy_fixture TO helpdesk_api`);
    await admin(
      `INSERT INTO public.open_policy_fixture (tenant_id) VALUES ('${a.id}'), ('${b.id}')`,
    );

    await expect(
      expectNoCrossTenantRows({ table: 'open_policy_fixture', owner: a, intruder: b }),
    ).rejects.toThrow(/open_policy_fixture/);
  });

  it('@unit expectNoCrossTenantRows refuses to pass on an empty table, which would prove nothing', async () => {
    const { a, b } = await twoTenants(stack);
    await admin(
      `CREATE TABLE public.empty_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
    );
    await admin(`GRANT SELECT ON public.empty_fixture TO helpdesk_api`);

    await expect(
      expectNoCrossTenantRows({ table: 'empty_fixture', owner: a, intruder: b }),
    ).rejects.toThrow(/empty_fixture.*no row/);
  });
});
