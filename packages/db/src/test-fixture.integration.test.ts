// INFRA-04 scenario 1, db fixture half: `startPostgres` (packages/db/src/__fixtures__/postgres.ts)
// migrates as the production-shape owner (ADR 0002) and hands out an app login that is helpdesk_api.
// The other half, for `startStack`, is in packages/testing/src/containers/stack.integration.test.ts.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { ROLES } from '@helpdesk/db/roles';
import { OWNER_ROLE, startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

let pgc: TestPostgres;

beforeAll(async () => {
  pgc = await startPostgres();
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

/** Login attributes of the user a connection runs as. */
async function whoAmI(
  url: string,
): Promise<{ who: string; rolsuper: boolean; rolbypassrls: boolean }> {
  return withClient(url, async (c) => {
    const { rows } = await c.query<{ who: string; rolsuper: boolean; rolbypassrls: boolean }>(
      `SELECT current_user AS who, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user`,
    );
    const row = rows[0];
    if (!row) throw new Error('current_user is not in pg_roles');
    return row;
  });
}

describe('@INFRA-04 Database tests migrate as the production-shape owner', () => {
  test('@INFRA-04 startPostgres migrates as a non-superuser owner without BYPASSRLS and the app connects as helpdesk_api', async () => {
    const url = await pgc.createDatabase();

    await pgc.migrateDatabase(url);

    // Whoever ran the migrations owns what they created, so the owners of the tables are the login
    // that migrated. A superuser run would leave the container superuser here.
    const owners = await withClient(url, async (c) => {
      const { rows } = await c.query<{ rolname: string; rolsuper: boolean; rolbypassrls: boolean }>(
        `SELECT DISTINCT r.rolname, r.rolsuper, r.rolbypassrls
           FROM pg_class c
           JOIN pg_namespace n ON n.oid = c.relnamespace
           JOIN pg_roles r ON r.oid = c.relowner
          WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`,
      );
      const tables = await c.query<{ relname: string }>(
        `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')`,
      );
      // Guard against passing on an empty schema.
      expect(tables.rows.map((r) => r.relname)).toEqual(
        expect.arrayContaining(['schema_migration', 'ticket']),
      );
      return rows;
    });
    expect(owners).toEqual([{ rolname: OWNER_ROLE, rolsuper: false, rolbypassrls: false }]);
    expect(await whoAmI(pgc.ownerUrl(url))).toEqual({
      who: OWNER_ROLE,
      rolsuper: false,
      rolbypassrls: false,
    });
    expect(await whoAmI(pgc.appUrl(url))).toEqual({
      who: ROLES.api,
      rolsuper: false,
      rolbypassrls: false,
    });
  });
});
