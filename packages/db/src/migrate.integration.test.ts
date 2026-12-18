// INFRA-04 scenario 2: migrate() refuses a login that bypasses row-level security, before it takes the
// advisory lock or creates anything (ADR 0002, "Migrations under forced RLS"). Real Postgres 18.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migrate } from '@helpdesk/db/migrate';
import {
  startPostgres,
  TEST_PASSWORD,
  withClient,
  type TestPostgres,
} from './__fixtures__/postgres';

const REFUSAL = 'Migration login must not bypass row-level security';

let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

/** A login with the owner's attributes (CREATEROLE, since migration 0001 creates roles) plus `attributes`. */
async function createLogin(url: string, name: string, attributes: string): Promise<string> {
  await withClient(url, async (c) => {
    await c.query(
      `CREATE ROLE ${c.escapeIdentifier(name)} LOGIN PASSWORD ${c.escapeLiteral(TEST_PASSWORD)} CREATEROLE ${attributes}`,
    );
    // Guard against a vacuous test: the login has the dangerous attribute.
    const { rows } = await c.query<{ dangerous: boolean }>(
      `SELECT rolsuper OR rolbypassrls AS dangerous FROM pg_roles WHERE rolname = $1`,
      [name],
    );
    expect(rows[0]?.dangerous).toBe(true);
  });
  const login = new URL(url);
  login.username = name;
  login.password = TEST_PASSWORD;
  return login.toString();
}

/** Everything a migration creates: application tables, `schema_migration` and the pg_trgm extension. */
async function whatExists(
  url: string,
): Promise<{ relations: string[]; schemaMigration: string | null; extensions: string[] }> {
  return withClient(url, async (c) => {
    const relations = await c.query<{ relname: string }>(
      `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')`,
    );
    const schemaMigration = await c.query<{ name: string | null }>(
      `SELECT to_regclass('public.schema_migration')::text AS name`,
    );
    const extensions = await c.query<{ extname: string }>(
      `SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'`,
    );
    return {
      relations: relations.rows.map((r) => r.relname),
      schemaMigration: schemaMigration.rows[0]?.name ?? null,
      extensions: extensions.rows.map((r) => r.extname),
    };
  });
}

describe('@INFRA-04 The migration runner refuses a login that bypasses isolation', () => {
  test.each([
    ['is a superuser', 'infra04_super', 'SUPERUSER'],
    ['has BYPASSRLS', 'infra04_bypass', 'NOSUPERUSER BYPASSRLS'],
  ] as const)(
    '@INFRA-04 a login that %s: migrate() stops with the refusal and applies nothing',
    async (_kind, name, attributes) => {
      const url = await pgc.createDatabase();
      const login = await createLogin(url, name, attributes);

      const failure = await migrate(login).then(
        () => undefined,
        (error: unknown) => error,
      );

      expect(failure, 'migrate() must refuse this login').toBeInstanceOf(Error);
      expect((failure as Error).message.startsWith(REFUSAL)).toBe(true);
      // Applies nothing: no application table, no schema_migration, no extension.
      expect(await whatExists(url)).toEqual({
        relations: [],
        schemaMigration: null,
        extensions: [],
      });

      // Control: the refusal is about the login. The production-shape owner migrates the same database.
      await migrate(pgc.ownerUrl(url));
      const after = await whatExists(url);
      expect(after.schemaMigration).toBe('schema_migration');
      expect(after.relations).toContain('ticket');
    },
  );
});
