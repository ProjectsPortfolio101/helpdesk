// INFRA-04 checkable rule: `pnpm db:migrate` (migrate.cli.ts) reads MIGRATION_DATABASE_URL only and never
// falls back to DATABASE_URL, which from INFRA-02b is the api's login (architect answer C1). The CLI
// runs as a real child process against a real Postgres 18 container.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

const CLI = fileURLToPath(new URL('./migrate.cli.ts', import.meta.url));
const PACKAGE_DIR = fileURLToPath(new URL('..', import.meta.url));

let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

/**
 * Runs the CLI with exactly `env` (plus PATH, which node needs) and returns its exit code and output.
 * Nothing else of the parent environment is passed, so a developer's own DATABASE_URL cannot leak in.
 */
function runCli(
  env: Record<string, string>,
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI], {
      cwd: PACKAGE_DIR,
      env: { PATH: process.env['PATH'] ?? '', ...env },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

/** Whether `schema_migration` exists, and how many migrations it records (0 when it does not exist). */
async function recorded(url: string): Promise<{ exists: boolean; count: number }> {
  return withClient(url, async (c) => {
    const exists = await c.query<{ name: string | null }>(
      `SELECT to_regclass('public.schema_migration')::text AS name`,
    );
    if (exists.rows[0]?.name == null) return { exists: false, count: 0 };
    const rows = await c.query<{ n: string }>('SELECT count(*) AS n FROM public.schema_migration');
    return { exists: true, count: Number(rows.rows[0]?.n) };
  });
}

describe('@INFRA-04 db:migrate reads MIGRATION_DATABASE_URL only', () => {
  test('@INFRA-04 with only DATABASE_URL set, the CLI exits 2 and applies nothing', async () => {
    const url = await pgc.createDatabase();
    // A perfectly valid owner connection in DATABASE_URL must still be ignored: it is the api's variable.
    const result = await runCli({ DATABASE_URL: pgc.ownerUrl(url) });

    expect(result.code, `stdout: ${result.stdout} stderr: ${result.stderr}`).toBe(2);
    expect(result.stderr).toContain('MIGRATION_DATABASE_URL');
    expect(await recorded(url)).toEqual({ exists: false, count: 0 });
  });

  test('@INFRA-04 with MIGRATION_DATABASE_URL set, the CLI migrates as that login and ignores DATABASE_URL', async () => {
    const url = await pgc.createDatabase();
    // DATABASE_URL points at nothing: if the CLI read it, it could not connect.
    const result = await runCli({
      MIGRATION_DATABASE_URL: pgc.ownerUrl(url),
      DATABASE_URL: 'postgres://nobody:nothing@127.0.0.1:1/none',
    });

    expect(result.code, `stdout: ${result.stdout} stderr: ${result.stderr}`).toBe(0);
    expect(result.stdout).toContain('Migrations are up to date.');
    const state = await recorded(url);
    expect(state.exists).toBe(true);
    expect(state.count).toBeGreaterThanOrEqual(14);
  });
});
