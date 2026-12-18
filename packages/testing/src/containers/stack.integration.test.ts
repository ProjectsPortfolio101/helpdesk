// Integration tests for the shared stack (containers/stack.ts): real Postgres 18 and Valkey 9 in
// Testcontainers. Stories: INFRA-03 ("start Postgres and Valkey once per worker, reset data between
// tests") and INFRA-04 (the schema is migrated by a non-superuser owner, as in production). Needs Docker.
import { connect } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import pg from 'pg';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { startStack, type TestStack } from './stack';

let stack: TestStack;

beforeAll(async () => {
  stack = await startStack();
}, 240_000);
beforeEach(async () => {
  await stack.reset();
});
afterAll(async () => {
  await stack?.stop();
});

/** Sends one RESP command to Valkey and returns the raw reply (no client library is a dependency). */
function valkey(command: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(stack.valkeyPort, stack.valkeyHost);
    const request = `*${command.length}\r\n${command.map((c) => `$${Buffer.byteLength(c)}\r\n${c}\r\n`).join('')}`;
    let reply = '';
    socket.setEncoding('utf8');
    socket.on('connect', () => socket.write(request));
    socket.on('data', (chunk: string) => {
      reply += chunk;
      // A simple reply ends at the first CRLF; a bulk reply ("$n\r\n<n bytes>\r\n") at its second.
      const complete =
        reply.startsWith('$') && !reply.startsWith('$-1')
          ? reply.split('\r\n').length > 2
          : reply.endsWith('\r\n');
      if (complete) socket.end();
    });
    socket.on('error', reject);
    socket.on('close', () => resolve(reply));
  });
}

/** Runs one query on a fresh connection and returns the rows. */
async function query<Row extends object>(url: string, sql: string): Promise<Row[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<Row>(sql)).rows;
  } finally {
    await client.end();
  }
}

describe('@INFRA-03 containers/stack.ts: Postgres 18 and Valkey 9 for integration tests', () => {
  it('@unit the database is PostgreSQL 18', async () => {
    const [row] = await query<{ v: number }>(
      stack.adminUrl,
      `SELECT current_setting('server_version_num')::int AS v`,
    );

    expect(row?.v).toBeGreaterThanOrEqual(180_000);
    expect(row?.v).toBeLessThan(190_000);
  });

  it('@unit the cache is Valkey 9', async () => {
    const info = await valkey(['INFO', 'server']);

    expect(info).toMatch(/valkey_version:9\./);
  });

  it('@unit every migration is applied: the schema exists and is recorded', async () => {
    const [row] = await query<{ ticket: string | null; applied: string }>(
      stack.adminUrl,
      `SELECT to_regclass('public.ticket')::text AS ticket,
              (SELECT count(*) FROM public.schema_migration)::text AS applied`,
    );

    expect(row?.ticket).toBe('ticket');
    expect(Number(row?.applied)).toBeGreaterThanOrEqual(14);
  });

  it.each([
    ['appUrl', 'helpdesk_api'],
    ['workerUrl', 'helpdesk_worker'],
  ] as const)(
    '@unit %s logs in as %s, which cannot bypass row-level security',
    async (field, role) => {
      const [row] = await query<{ who: string; rolsuper: boolean; rolbypassrls: boolean }>(
        stack[field],
        `SELECT current_user AS who, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
      );

      expect(row).toEqual({ who: role, rolsuper: false, rolbypassrls: false });
    },
  );

  it('@unit as the app role without a tenant context, seeded tenant rows are invisible (RLS is on)', async () => {
    await seedTwoTenants(stack.adminUrl);

    const [row] = await query<{ n: string }>(
      stack.appUrl,
      'SELECT count(*)::text AS n FROM public.ticket',
    );
    const [owner] = await query<{ n: string }>(
      stack.adminUrl,
      'SELECT count(*)::text AS n FROM public.ticket',
    );

    expect(Number(owner?.n)).toBeGreaterThan(0); // the rows exist
    expect(row?.n).toBe('0'); // and the app role, with no tenant, sees none
  });

  it('@unit startStack returns the same running stack to every caller in a worker', async () => {
    const again = await startStack();

    expect(again).toBe(stack);
    expect(again.adminUrl).toBe(stack.adminUrl);
  });

  it('@unit reset empties the database and Valkey, keeps the schema, and the data can be seeded again', async () => {
    await seedTwoTenants(stack.adminUrl);
    expect(await valkey(['SET', 'leftover', 'from-an-earlier-test'])).toBe('+OK\r\n');

    await stack.reset();

    const [after] = await query<{ tenants: string; tickets: string; migrations: string }>(
      stack.adminUrl,
      `SELECT (SELECT count(*) FROM public.tenant)::text AS tenants,
              (SELECT count(*) FROM public.ticket)::text AS tickets,
              (SELECT count(*) FROM public.schema_migration)::text AS migrations`,
    );
    expect(after?.tenants).toBe('0');
    expect(after?.tickets).toBe('0');
    expect(Number(after?.migrations)).toBeGreaterThanOrEqual(14); // bookkeeping is not truncated
    expect(await valkey(['GET', 'leftover'])).toBe('$-1\r\n'); // nil
    await expect(seedTwoTenants(stack.adminUrl)).resolves.toMatchObject({
      tenantA: expect.any(String),
    });
  });
});

describe('@INFRA-04 Database tests migrate as the production-shape owner', () => {
  it('@INFRA-04 startStack migrates as a non-superuser owner without BYPASSRLS and the app connects as helpdesk_api', async () => {
    // Whoever ran the migrations owns what they created, so the owners of the tables are the login
    // that migrated. A superuser run would leave the container superuser here.
    const owners = await query<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>(
      stack.adminUrl,
      `SELECT DISTINCT r.rolname, r.rolsuper, r.rolbypassrls
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
         JOIN pg_roles r ON r.oid = c.relowner
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`,
    );
    const tables = await query<{ relname: string }>(
      stack.adminUrl,
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`,
    );
    // Guard against passing on an empty schema.
    expect(tables.map((r) => r.relname)).toEqual(
      expect.arrayContaining(['schema_migration', 'ticket']),
    );

    expect(owners).toEqual([
      { rolname: 'helpdesk_migrator', rolsuper: false, rolbypassrls: false },
    ]);
    const [owner] = await query<{ who: string; rolsuper: boolean; rolbypassrls: boolean }>(
      stack.ownerUrl,
      `SELECT current_user AS who, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    expect(owner).toEqual({ who: 'helpdesk_migrator', rolsuper: false, rolbypassrls: false });
    const [app] = await query<{ who: string }>(stack.appUrl, `SELECT current_user AS who`);
    expect(app?.who).toBe('helpdesk_api');
  });
});
