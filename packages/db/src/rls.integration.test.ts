// ARCH-01a scenario "Every tenant-owned table is isolated": the migration lint passes on the real
// schema and names a table that breaks any one RLS rule. Real Postgres 18 via Testcontainers.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { lintRls } from '@helpdesk/db/rls-lint';
import { migrate } from '@helpdesk/db/migrate';
import { LEAKY_TABLES } from './__fixtures__/leaky-tables';
import { startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

const run = promisify(execFile);
let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

describe('@ARCH-01a Every tenant-owned table is isolated', () => {
  test('@ARCH-01a lint returns no problems on the migrated schema', async () => {
    const url = await pgc.createDatabase();
    await pgc.migrateDatabase(url);

    expect(await lintRls(url)).toEqual([]);
  });

  test('@ARCH-01a migrate is safe to run twice', async () => {
    const url = await pgc.createDatabase();
    await pgc.migrateDatabase(url);
    await migrate(pgc.ownerUrl(url));

    expect(await lintRls(url)).toEqual([]);
  });

  // Cannot pass vacuously: the lint must find real defects, one rule at a time.
  test.each(LEAKY_TABLES.map((t) => [t.name, t.sql] as const))(
    '@ARCH-01a lint names %s',
    async (name, sql) => {
      const url = await pgc.createDatabase();
      await pgc.migrateDatabase(url);
      await withClient(url, (c) => c.query(sql));

      const problems = await lintRls(url);

      expect(problems.map((p) => p.table)).toContain(name);
      expect(problems.find((p) => p.table === name)?.problem).toBeTruthy();
    },
  );

  test('@ARCH-01a the lint:rls command fails the build and names the table', async () => {
    const url = await pgc.createDatabase();
    await pgc.migrateDatabase(url);
    const broken = LEAKY_TABLES[0]!;
    await withClient(url, (c) => c.query(broken.sql));

    const result = await run('pnpm', ['run', 'lint:rls'], {
      cwd: new URL('..', import.meta.url),
      env: { ...process.env, DATABASE_URL: url },
    }).then(
      () => ({ code: 0, output: '' }),
      (e: { code?: number; stdout?: string; stderr?: string }) => ({
        code: e.code ?? 1,
        output: `${e.stdout ?? ''}${e.stderr ?? ''}`,
      }),
    );

    expect(result.code).not.toBe(0);
    expect(result.output).toContain(broken.name);
  }, 60_000);
});
