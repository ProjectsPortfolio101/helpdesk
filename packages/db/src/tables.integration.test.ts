// ARCH-01a list-coverage check: TENANT_TABLES plus GLOBAL_TABLES name every public table exactly once,
// so a new table cannot dodge the lint or the leak test by being left off the lists.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migrate } from '@helpdesk/db/migrate';
import { GLOBAL_TABLES, TENANT_TABLES } from '@helpdesk/db/tables';
import { startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

describe('@ARCH-01a Table lists match the migrated schema', () => {
  test('@ARCH-01a TENANT_TABLES plus GLOBAL_TABLES equal the public tables, each exactly once', async () => {
    const url = await pgc.createDatabase();
    await migrate(url);

    const catalog = await withClient(url, async (c) => {
      const { rows } = await c.query<{ tablename: string }>(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      );
      return rows.map((r) => r.tablename);
    });

    const listed = [...TENANT_TABLES, ...GLOBAL_TABLES.map((t) => t.name)];
    expect(new Set(listed).size, 'a table is listed twice').toBe(listed.length);
    expect([...listed].sort((a, b) => a.localeCompare(b))).toEqual(
      [...catalog].sort((a, b) => a.localeCompare(b)),
    );
  });

  test('@ARCH-01a every global table has a one-line reason', () => {
    expect(TENANT_TABLES.length).toBeGreaterThan(0);
    for (const t of GLOBAL_TABLES) {
      expect(t.reason.trim(), `${t.name} has no reason`).not.toBe('');
      expect(t.reason, `${t.name} reason is not one line`).not.toContain('\n');
    }
  });
});
