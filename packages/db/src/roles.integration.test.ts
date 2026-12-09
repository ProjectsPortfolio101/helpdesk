// ARCH-01a scenario "The application role cannot bypass RLS": reads the catalog for the API and worker roles.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';
import { startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

let pgc: TestPostgres;
let url: string;

beforeAll(async () => {
  pgc = await startPostgres();
  url = await pgc.createDatabase();
  await migrate(url);
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

describe('@ARCH-01a The application role cannot bypass RLS', () => {
  test('@ARCH-01a the API and worker roles are two distinct, existing roles', async () => {
    expect(ROLES.api).not.toEqual(ROLES.worker);
    await withClient(url, async (c) => {
      const { rows } = await c.query<{ rolname: string }>(
        `SELECT rolname FROM pg_roles WHERE rolname = ANY($1)`,
        [[ROLES.api, ROLES.worker]],
      );
      expect(rows.map((r) => r.rolname).sort((a, b) => a.localeCompare(b))).toEqual(
        [ROLES.api, ROLES.worker].sort((a, b) => a.localeCompare(b)),
      );
    });
  });

  describe.each([
    ['api', () => ROLES.api],
    ['worker', () => ROLES.worker],
  ] as const)('the %s role', (_label, getRole) => {
    test('@ARCH-01a is not a superuser and does not have BYPASSRLS', async () => {
      await withClient(url, async (c) => {
        const { rows } = await c.query<{ rolsuper: boolean; rolbypassrls: boolean }>(
          `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = $1`,
          [getRole()],
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
      });
    });

    test('@ARCH-01a owns no table and is not a member of any table owner', async () => {
      await withClient(url, async (c) => {
        const { rows: tables } = await c.query<{ tablename: string; tableowner: string }>(
          `SELECT tablename, tableowner FROM pg_tables WHERE schemaname = 'public'`,
        );
        // Guard against passing on an empty schema.
        expect(tables.length).toBeGreaterThan(0);
        expect(tables.filter((t) => t.tableowner === getRole())).toEqual([]);

        // Membership of an owner role would let SET ROLE regain owner rights, which skip RLS unless forced.
        for (const owner of new Set(tables.map((t) => t.tableowner))) {
          const { rows } = await c.query<{ member: boolean }>(
            `SELECT pg_has_role($1, $2, 'MEMBER') AS member`,
            [getRole(), owner],
          );
          expect(rows[0]?.member, `role is a member of table owner ${String(owner)}`).toBe(false);
        }
      });
    });
  });
});
