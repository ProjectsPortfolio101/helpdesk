// Integration tests for the two-tenant leak helper (tenancy/two-tenants.ts). Story: INFRA-03
// ("the two-tenant helper: two workspaces with a row each, for leak tests"). Needs Docker.
//
// The helper must be able to FAIL: the last tests build a table that leaks on purpose and check that
// the helper reports it. A leak helper that cannot fail would make every later leak test pass for free.
//
// The INFRA-15 blocks at the end of the file make the helper reliable on CI: a fixed number of app-role
// connections however many tables are checked, no tenant context carried between queries, and the
// negative checks kept intact.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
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

  // INFRA-15: explicit 15,000 ms limit (Vitest's default is 5,000 ms). On CI this test took 5,572 ms and
  // failed (run 49162131003, attempt 1), then 3,636 ms (attempt 2) and 4,420 ms (run 49157866015), because
  // the helper opened a connection for each of its 164 queries. The helper now keeps one connection per
  // tenant and the test takes well under a second; the limit is only the safety net, about three times the
  // worst time seen. The real guard is the connection-count test below, which fails on the number itself.
  it('@unit expectNoCrossTenantRows passes for every tenant table when RLS holds, in both directions', async () => {
    const { a, b } = await twoTenants(stack);

    for (const table of TENANT_TABLES) {
      await expectNoCrossTenantRows({ table, owner: a, intruder: b });
      await expectNoCrossTenantRows({ table, owner: b, intruder: a });
    }
  }, 15_000);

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

/** Counts the connections the leak check opens as `helpdesk_api` (INFRA-15, "Counter on connections"). */
interface ConnectionCounter {
  /** The user name of every `pg.Client` connection opened since the counter was created, in order. */
  users(): string[];
  /** Stops counting and restores `pg.Client.prototype.connect`. */
  stop(): void;
}

/**
 * Spies on `pg.Client.prototype.connect`, which every client reaches whether it is created directly or
 * by a pool. Create it after the seed, so the superuser connections made for setup are not counted;
 * it also records any other user, so a test can prove the helper never logs in as a superuser.
 */
function countConnections(): ConnectionCounter {
  const spy = vi.spyOn(pg.Client.prototype, 'connect');
  return {
    users: () =>
      spy.mock.contexts.map((client) => {
        const params = (client as { connectionParameters?: { user?: string } })
          .connectionParameters;
        return params?.user ?? '(unknown)';
      }),
    stop: () => {
      spy.mockRestore();
    },
  };
}

describe('@INFRA-15 the leak check opens a fixed number of connections however many tables it covers', () => {
  // The count, not the clock, is the guard. The limit is the 15,000 ms the story justifies for the slow
  // test: a helper that went back to one connection per query took 3.6 to 5.6 s here on CI, so the count
  // is still reported with room to spare, and a hung connection cannot hold the suite for long.
  const COUNT_TEST_LIMIT_MS = 15_000;

  const rows: { name: string; pick: (all: readonly string[]) => string[] }[] = [
    { name: '1 tenant table', pick: (all) => all.slice(0, 1) },
    { name: 'every tenant table (41)', pick: (all) => [...all] },
  ];

  it.each(rows)(
    '@unit at most 4 connections are opened as helpdesk_api for $name, in both directions',
    async ({ name, pick }) => {
      const { a, b } = await twoTenants(stack);
      const tables = pick(TENANT_TABLES);
      const counter = countConnections();
      let users: string[];
      try {
        for (const table of tables) {
          await expectNoCrossTenantRows({ table, owner: a, intruder: b });
          await expectNoCrossTenantRows({ table, owner: b, intruder: a });
        }
      } finally {
        users = counter.users();
        counter.stop();
      }
      const appConnections = users.filter((user) => user === 'helpdesk_api').length;
      console.info(
        `@INFRA-15 ${name}: ${tables.length} table(s), ${appConnections} helpdesk_api connection(s)`,
      );

      // A counter that saw nothing would pass for free, so prove it is wired to the helper.
      expect(appConnections, 'the counter saw no helpdesk_api connection at all').toBeGreaterThan(
        0,
      );
      // The helper promises to log in as the app role only, never as a superuser.
      expect(users.filter((user) => user !== 'helpdesk_api')).toEqual([]);
      expect(
        appConnections,
        `${appConnections} connections were opened as helpdesk_api for ${tables.length} table(s)`,
      ).toBeLessThanOrEqual(4);
    },
    COUNT_TEST_LIMIT_MS,
  );
});

// Today each handle has its own connection, so these guard against carry-over only if connections are ever shared.
describe("@INFRA-15 one tenant's context never carries over into the next query", () => {
  /** One step: which tenant's handle runs, and whether Postgres must refuse the query. */
  type Step = { who: 'a' | 'b'; refused?: true };
  const orders: { order: string; steps: Step[] }[] = [
    {
      order: 'A, B, A, B',
      steps: [{ who: 'a' }, { who: 'b' }, { who: 'a' }, { who: 'b' }],
    },
    {
      order: 'A refused by Postgres (a table that does not exist), then B, then A',
      steps: [{ who: 'a', refused: true }, { who: 'b' }, { who: 'a' }],
    },
  ];

  it.each(orders)(
    '@unit @security every result holds only the tenant id of the handle that ran it: $order',
    async ({ steps }) => {
      const tenants = await twoTenants(stack);

      for (const step of steps) {
        const handle = tenants[step.who];
        if (step.refused) {
          // The failed query must end its transaction and leave nothing behind for the next one.
          await expect(
            handle.query('SELECT tenant_id::text FROM public.table_that_does_not_exist'),
          ).rejects.toThrow(/table_that_does_not_exist/);
          continue;
        }
        const rows = await handle.query<{ tenant_id: string }>(
          'SELECT tenant_id::text FROM public.ticket',
        );
        // Rows must exist, or "only my tenant" would hold for an empty answer.
        expect(rows.length, `tenant ${step.who} saw no ticket`).toBeGreaterThan(0);
        expect(new Set(rows.map((row) => row.tenant_id))).toEqual(new Set([handle.id]));
      }
    },
  );
});

describe('@INFRA-15 un-awaited calls on one handle never share a transaction', () => {
  const TICKET_CALLS_PER_HANDLE = 10;

  it('@unit @security ten un-awaited ticket queries per handle, with a refused one between, each see only their own tenant', async () => {
    const { a, b } = await twoTenants(stack);
    // Warm both connections first. A handle opens its connection on the first query, so without this the
    // parallel calls would each open their own connection, share nothing, and pass even with no queue.
    await a.query('SELECT 1 AS one');
    await b.query('SELECT 1 AS one');

    const tickets = (handle: typeof a) =>
      handle.query<{ tenant_id: string }>('SELECT tenant_id::text FROM public.ticket');
    const refused = (handle: typeof a) =>
      handle.query('SELECT tenant_id::text FROM public.table_that_does_not_exist');
    // One refused query sits in the middle of each handle's batch. Without the queue all of a handle's
    // calls share one transaction, the refusal aborts it, and every ticket query after it fails with
    // 25P02. Ten identical queries alone would not show that: they all see the same tenant either way.
    // Nothing is awaited between calls: all 22 are in flight at once.
    const batch = (handle: typeof a) => [
      ...Array.from({ length: TICKET_CALLS_PER_HANDLE / 2 }, () => tickets(handle)),
      refused(handle),
      ...Array.from({ length: TICKET_CALLS_PER_HANDLE / 2 }, () => tickets(handle)),
    ];
    const settled = await Promise.allSettled([...batch(a), ...batch(b)]);

    const perHandle = TICKET_CALLS_PER_HANDLE + 1;
    settled.forEach((outcome, index) => {
      const owner = index < perHandle ? a : b;
      const position = index % perHandle;
      const label = `call ${position} on tenant ${owner === a ? 'A' : 'B'}`;
      if (position === TICKET_CALLS_PER_HANDLE / 2) {
        expect(outcome.status, `${label} must be refused`).toBe('rejected');
        expect(String((outcome as PromiseRejectedResult).reason)).toMatch(
          /table_that_does_not_exist/,
        );
        return;
      }
      expect(outcome.status, `${label}: ${String((outcome as PromiseRejectedResult).reason)}`).toBe(
        'fulfilled',
      );
      const rows = (outcome as PromiseFulfilledResult<{ tenant_id: string }[]>).value;
      // Rows must exist: a call that lost its tenant context returns zero rows, and for an intruder
      // check zero rows would be a false pass.
      expect(rows.length, `${label} saw no ticket`).toBeGreaterThan(0);
      expect(new Set(rows.map((row) => row.tenant_id)), label).toEqual(new Set([owner.id]));
    });
  });
});

describe('@INFRA-15 the leak check still fails when row-level security is wrong', () => {
  // Not a duplicate of the three INFRA-03 negative tests above: those check one direction (A owns, B
  // intrudes); these run the same fixtures in both directions, which the story requires.
  /** Builds one of the three fixtures as the superuser, granted to the app role, with a row per tenant. */
  const fixtures: {
    fixture: string;
    message: RegExp;
    build: (a: string, b: string) => Promise<void>;
  }[] = [
    {
      fixture: 'leaky_fixture',
      message: /leaky_fixture.*can read 1 row\(s\) of another tenant/,
      build: async (a, b) => {
        await admin(
          `CREATE TABLE public.leaky_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
        );
        await admin(`GRANT SELECT ON public.leaky_fixture TO helpdesk_api`);
        await admin(`INSERT INTO public.leaky_fixture (tenant_id) VALUES ('${a}'), ('${b}')`);
      },
    },
    {
      fixture: 'open_policy_fixture',
      message: /open_policy_fixture.*can read 1 row\(s\) of another tenant/,
      build: async (a, b) => {
        await admin(
          `CREATE TABLE public.open_policy_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
        );
        await admin(`ALTER TABLE public.open_policy_fixture ENABLE ROW LEVEL SECURITY`);
        await admin(`ALTER TABLE public.open_policy_fixture FORCE ROW LEVEL SECURITY`);
        await admin(`CREATE POLICY open ON public.open_policy_fixture USING (true)`);
        await admin(`GRANT SELECT ON public.open_policy_fixture TO helpdesk_api`);
        await admin(`INSERT INTO public.open_policy_fixture (tenant_id) VALUES ('${a}'), ('${b}')`);
      },
    },
    {
      fixture: 'empty_fixture',
      message: /empty_fixture.*no row/,
      build: async () => {
        await admin(
          `CREATE TABLE public.empty_fixture (id serial PRIMARY KEY, tenant_id uuid NOT NULL)`,
        );
        await admin(`GRANT SELECT ON public.empty_fixture TO helpdesk_api`);
      },
    },
  ];

  it.each(fixtures)(
    '@unit @security the check throws for $fixture in both tenants',
    async ({ fixture, message, build }) => {
      const { a, b } = await twoTenants(stack);
      await build(a.id, b.id);

      // "In both tenants": each one as owner, then as intruder. Both directions must refuse.
      await expect(
        expectNoCrossTenantRows({ table: fixture, owner: a, intruder: b }),
      ).rejects.toThrow(message);
      await expect(
        expectNoCrossTenantRows({ table: fixture, owner: b, intruder: a }),
      ).rejects.toThrow(message);
    },
  );
});

describe('@INFRA-15 handles do not leave connections behind', () => {
  /** Counts the app-role sessions the server holds right now, read as the superuser. */
  const appSessions = async (): Promise<number> =>
    Number(
      (
        await admin<{ n: string }>(
          `SELECT count(*)::text AS n FROM pg_stat_activity WHERE usename = 'helpdesk_api'`,
        )
      )[0]?.n,
    );

  it('@unit stack.reset() closes the connection a handle kept open', async () => {
    const { a } = await twoTenants(stack);
    await a.query('SELECT 1 AS one');
    // Without this, "no sessions after reset" would also pass if the handle never kept one.
    expect(await appSessions()).toBe(1);

    await stack.reset();

    // The server ends a session a moment after the client says goodbye, so wait for the real condition.
    await expect.poll(appSessions).toBe(0);
  });
});
