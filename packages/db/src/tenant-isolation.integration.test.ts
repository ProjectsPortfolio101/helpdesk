// ARCH-01a scenarios "Cross-tenant leak test proves isolation" and "Missing tenant context fails closed".
// Acts as the application roles (SET ROLE) against a seeded two-tenant database, so it proves the
// database itself refuses, not the app's filters.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { TENANT_TABLES } from '@helpdesk/db/tables';
import {
  asRole,
  startPostgres,
  table,
  withClient,
  type TestPostgres,
} from './__fixtures__/postgres';

let pgc: TestPostgres;
let url: string;
let tenantA: string;
let tenantB: string;

beforeAll(async () => {
  pgc = await startPostgres();
  url = await pgc.createDatabase();
  await migrate(url);
  ({ tenantA, tenantB } = await seedTwoTenants(url));
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

// Both roles that touch tenant data must be sealed: the API and the workers.
const roleNames = [
  ['api', () => ROLES.api],
  ['worker', () => ROLES.worker],
] as const;

describe('@ARCH-01a Cross-tenant leak test proves isolation', () => {
  test('@ARCH-01a the lists and seed are not empty, so the checks below cannot pass vacuously', () => {
    expect(TENANT_TABLES.length).toBeGreaterThan(0);
    expect(tenantA).not.toEqual(tenantB);
  });

  test('@ARCH-01a every tenant-owned table has at least one row for tenant A and one for tenant B', async () => {
    await withClient(url, async (c) => {
      for (const name of TENANT_TABLES) {
        for (const [label, id] of [
          ['A', tenantA],
          ['B', tenantB],
        ] as const) {
          const { rows } = await c.query<{ n: string }>(
            `SELECT count(*) AS n FROM ${table(c, name)} WHERE tenant_id = $1`,
            [id],
          );
          expect(Number(rows[0]?.n), `${name} has no tenant ${label} row`).toBeGreaterThan(0);
        }
      }
    });
  });

  describe.each(roleNames)('as the %s role', (_label, getRole) => {
    test('@ARCH-01a tenant B reads no tenant A row from any tenant-owned table', async () => {
      await asRole(url, getRole(), tenantB, async (c) => {
        for (const name of TENANT_TABLES) {
          const filtered = await c.query(`SELECT * FROM ${table(c, name)} WHERE tenant_id = $1`, [
            tenantA,
          ]);
          expect(filtered.rows, `${name}: tenant A rows visible to tenant B`).toHaveLength(0);

          // No WHERE on purpose: the database alone must hide tenant A.
          const all = await c.query<{ tenant_id: string }>(
            `SELECT tenant_id FROM ${table(c, name)}`,
          );
          expect(
            all.rows.filter((r) => r.tenant_id === tenantA),
            `${name}: unfiltered select leaked tenant A`,
          ).toHaveLength(0);
        }
      });
    });

    test('@ARCH-01a tenant A still reads its own rows (isolation is not just an empty result)', async () => {
      await asRole(url, getRole(), tenantA, async (c) => {
        for (const name of TENANT_TABLES) {
          const { rows } = await c.query(`SELECT 1 FROM ${table(c, name)} WHERE tenant_id = $1`, [
            tenantA,
          ]);
          expect(rows.length, `${name}: tenant A cannot see its own rows`).toBeGreaterThan(0);
        }
      });
    });

    test('@ARCH-01a tenant B cannot update or delete tenant A rows', async () => {
      await asRole(url, getRole(), tenantB, async (c) => {
        for (const name of TENANT_TABLES) {
          const upd = await c.query(
            `UPDATE ${table(c, name)} SET tenant_id = tenant_id WHERE tenant_id = $1`,
            [tenantA],
          );
          expect(upd.rowCount, `${name}: update reached tenant A`).toBe(0);
          const del = await c.query(`DELETE FROM ${table(c, name)} WHERE tenant_id = $1`, [
            tenantA,
          ]);
          expect(del.rowCount, `${name}: delete reached tenant A`).toBe(0);
        }
      });
    });
  });
});

describe('@ARCH-01a Missing tenant context fails closed', () => {
  describe.each(roleNames)('as the %s role', (_label, getRole) => {
    test('@ARCH-01a with app.tenant_id never set, every tenant-owned table returns zero rows', async () => {
      await asRole(url, getRole(), undefined, async (c) => {
        for (const name of TENANT_TABLES) {
          const { rows } = await c.query(`SELECT * FROM ${table(c, name)}`);
          expect(rows, `${name}: rows visible without tenant context`).toHaveLength(0);
        }
      });
    });

    test('@ARCH-01a with app.tenant_id set to an empty string, every tenant-owned table returns zero rows', async () => {
      await asRole(url, getRole(), '', async (c) => {
        for (const name of TENANT_TABLES) {
          const { rows } = await c.query(`SELECT * FROM ${table(c, name)}`);
          expect(rows, `${name}: rows visible with empty tenant context`).toHaveLength(0);
        }
      });
    });
  });
});
