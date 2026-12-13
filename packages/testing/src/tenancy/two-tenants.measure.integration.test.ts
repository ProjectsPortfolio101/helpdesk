// INFRA-15 measurement probe: splits the time of the 164 leak-check queries into connect, BEGIN,
// tenant setting, query, and rollback plus close, using the helper's original per-query connection.
// Temporary: removed in the commit that fixes the helper.
import { afterAll, beforeAll, expect, it } from 'vitest';
import pg from 'pg';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { TENANT_TABLES } from '@helpdesk/db/tables';
import { startStack, type TestStack } from '../containers/stack';

let stack: TestStack;
beforeAll(async () => {
  stack = await startStack();
  await stack.reset();
}, 240_000);
afterAll(async () => {
  await stack?.stop();
});

const ms = () => Number(process.hrtime.bigint()) / 1e6;

it('@INFRA-15 measure: where the time goes in the per-query connection helper', async () => {
  const { tenantA, tenantB } = await seedTwoTenants(stack.adminUrl);
  const t = { connect: 0, begin: 0, setTenant: 0, query: 0, rollback: 0, close: 0 };
  let queries = 0;
  const run = async (id: string, sql: string) => {
    queries += 1;
    let s = ms();
    const client = new pg.Client({ connectionString: stack.appUrl });
    await client.connect();
    t.connect += ms() - s;
    s = ms();
    await client.query('BEGIN');
    t.begin += ms() - s;
    s = ms();
    await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [id]);
    t.setTenant += ms() - s;
    s = ms();
    await client.query(sql);
    t.query += ms() - s;
    s = ms();
    await client.query('ROLLBACK');
    t.rollback += ms() - s;
    s = ms();
    await client.end();
    t.close += ms() - s;
  };
  const start = ms();
  for (const table of TENANT_TABLES) {
    const sql = `SELECT tenant_id::text AS tenant_id FROM public.${pg.escapeIdentifier(table)}`;
    for (const [owner, intruder] of [
      [tenantA, tenantB],
      [tenantB, tenantA],
    ] as const) {
      await run(owner, sql);
      await run(intruder, sql);
    }
  }
  const total = ms() - start;
  const r = (n: number) => `${n.toFixed(0)} ms (${((n / total) * 100).toFixed(1)}%)`;
  console.info(
    `@INFRA-15 MEASURE queries=${queries} total=${total.toFixed(0)} ms | connect ${r(t.connect)} | begin ${r(t.begin)} | set_config ${r(t.setTenant)} | query ${r(t.query)} | rollback ${r(t.rollback)} | close ${r(t.close)}`,
  );
  expect(queries).toBe(164);
}, 120_000);
