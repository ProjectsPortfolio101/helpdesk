// ARCH-01a scenarios "Cross-tenant leak test proves isolation" and "Missing tenant context fails closed".
// Acts as the application roles (SET ROLE) against a seeded two-tenant database, so it proves the
// database itself refuses, not the app's filters.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type pg from 'pg';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { APPEND_ONLY_TABLES, TENANT_TABLES } from '@helpdesk/db/tables';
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

/**
 * ARCH-01b: on append-only tables the database may refuse an update or delete with 42501 before
 * any row is matched (privilege is checked first), so each statement runs in its own savepoint.
 * Either 42501 or zero rows is accepted; tenant A's rows must be unchanged afterwards.
 * Must run inside an `asRole` transaction as tenant B.
 */
async function expectAppendOnlyRefusedOrNoop(
  c: pg.Client,
  role: string,
  name: string,
): Promise<void> {
  const snapshot = async (): Promise<string[]> => {
    await c.query('RESET ROLE'); // back to the session owner, only to read tenant A's rows
    try {
      const { rows } = await c.query<{ j: string }>(
        `SELECT row_to_json(t)::text AS j FROM ${table(c, name)} t WHERE tenant_id = $1 ORDER BY id`,
        [tenantA],
      );
      return rows.map((r) => r.j);
    } finally {
      await c.query(`SET LOCAL ROLE ${c.escapeIdentifier(role)}`);
    }
  };
  const before = await snapshot();
  expect(before.length, `${name}: no tenant A row to protect`).toBeGreaterThan(0);
  const statements = [
    ['update', `UPDATE ${table(c, name)} SET tenant_id = tenant_id WHERE tenant_id = $1`],
    ['delete', `DELETE FROM ${table(c, name)} WHERE tenant_id = $1`],
  ] as const;
  for (const [label, sql] of statements) {
    await c.query('SAVEPOINT append_only_attempt');
    let outcome: string;
    try {
      const res = await c.query(sql, [tenantA]);
      outcome = `rowCount:${String(res.rowCount)}`;
    } catch (error) {
      outcome = `error:${(error as { code?: string }).code ?? 'unknown'}`;
    }
    await c.query('ROLLBACK TO SAVEPOINT append_only_attempt');
    expect(
      ['error:42501', 'rowCount:0'],
      `${name}: ${label} on tenant A rows was neither refused nor a no-op`,
    ).toContain(outcome);
  }
  expect(await snapshot(), `${name}: tenant A rows changed`).toEqual(before);
}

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
          if (APPEND_ONLY_TABLES.includes(name)) {
            await expectAppendOnlyRefusedOrNoop(c, getRole(), name);
            continue;
          }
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

// ADR 0004 key: tenants/<tenant_id>/<kind>/<row_id>, both ids lower-case UUIDs, kind fixed per table.
const KEY_TABLES = [
  {
    name: 'attachment',
    column: 'storage_key',
    kind: 'attachments',
    insert: (key: string, id: string) => ({
      sql: `INSERT INTO attachment (tenant_id, id, filename, content_type, size, storage_key)
            VALUES (current_setting('app.tenant_id')::uuid, $1, 'a.txt', 'text/plain', 1, $2)`,
      params: [id, key],
    }),
  },
  {
    name: 'suspended_email',
    column: 'raw_storage_key',
    kind: 'inbound-email',
    insert: (key: string, id: string) => ({
      sql: `INSERT INTO suspended_email (tenant_id, id, from_address, reason, raw_storage_key)
            VALUES (current_setting('app.tenant_id')::uuid, $1, 'a@example.com', 'test', $2)`,
      params: [id, key],
    }),
  },
] as const;

describe('@ARCH-01a Storage keys follow the ADR 0004 format', () => {
  const rowId = '0197a2b4-7c3e-7d11-9a55-3f2b1c0d9e88';
  const otherId = '0197a2b4-7c3e-7d11-9a55-3f2b1c0d9e99';

  describe.each(KEY_TABLES)('$name', (t) => {
    const badKeys: [string, (a: string, b: string) => string][] = [
      ['a path-traversal key into tenant B', (a, b) => `tenants/${a}/../${b}/${t.kind}/${otherId}`],
      ['a key with an empty path segment', (a) => `tenants/${a}//x`],
      ['a key with an unknown kind', (a) => `tenants/${a}/avatars/${otherId}`],
      ['a key with an extra trailing segment', (a) => `tenants/${a}/${t.kind}/${otherId}/x`],
      ['a key whose row id is not a UUID', (a) => `tenants/${a}/${t.kind}/not-a-uuid`],
      [
        'a key whose row id is upper case',
        (a) => `tenants/${a}/${t.kind}/${otherId.toUpperCase()}`,
      ],
    ];

    test.each(badKeys)('@ARCH-01a rejects %s', async (_label, build) => {
      await asRole(url, ROLES.api, tenantA, async (c) => {
        const { sql, params } = t.insert(build(tenantA, tenantB), otherId);
        await expect(c.query(sql, params)).rejects.toThrow(/violates check constraint/);
      });
    });

    test('@ARCH-01a accepts a key in the exact ADR 0004 format', async () => {
      await asRole(url, ROLES.api, tenantA, async (c) => {
        const { sql, params } = t.insert(`tenants/${tenantA}/${t.kind}/${rowId}`, rowId);
        const res = await c.query(sql, params);
        expect(res.rowCount).toBe(1);
      });
    });
  });
});

describe('@ARCH-01a Cross-tenant leak test proves isolation: write side', () => {
  describe.each(roleNames)('as the %s role', (_label, getRole) => {
    // Generic by design: copy one of tenant B's own rows, re-labelled as tenant A. The database
    // checks row-level security before constraints, so the refusal must be the policy, not a key clash.
    test('@ARCH-01a tenant B cannot insert a row labelled tenant A into any tenant-owned table', async () => {
      for (const name of TENANT_TABLES) {
        await asRole(url, getRole(), tenantB, async (c) => {
          const t = table(c, name);
          const attempt = c.query(
            `INSERT INTO ${t}
               SELECT (jsonb_populate_record(null::${t}, to_jsonb(r) || jsonb_build_object('tenant_id', $1::text))).*
                 FROM ${t} r WHERE r.tenant_id = $2 LIMIT 1`,
            [tenantA, tenantB],
          );
          await expect(attempt, `${name}: insert for tenant A was not refused`).rejects.toThrow(
            /row-level security/,
          );
        });
      }
    });

    test('@ARCH-01a tenant B cannot move its own row to tenant A by updating tenant_id', async () => {
      for (const name of TENANT_TABLES) {
        await asRole(url, getRole(), tenantB, async (c) => {
          const sql = `UPDATE ${table(c, name)} SET tenant_id = $1 WHERE tenant_id = $2`;
          if (!APPEND_ONLY_TABLES.includes(name)) {
            await expect(
              c.query(sql, [tenantA, tenantB]),
              `${name}: tenant_id change was not refused`,
            ).rejects.toThrow(/row-level security/);
            return;
          }
          // ARCH-01b: privilege is checked before any row is matched, so 42501 is also a refusal.
          const snapshot = async (): Promise<string[]> => {
            const { rows } = await c.query<{ j: string }>(
              `SELECT row_to_json(t)::text AS j FROM ${table(c, name)} t WHERE tenant_id = $1 ORDER BY id`,
              [tenantB],
            );
            return rows.map((r) => r.j);
          };
          const before = await snapshot();
          expect(before.length, `${name}: no tenant B row to protect`).toBeGreaterThan(0);
          await c.query('SAVEPOINT move_tenant_attempt');
          let message = '';
          let code = '';
          try {
            await c.query(sql, [tenantA, tenantB]);
          } catch (error) {
            message = (error as Error).message;
            code = (error as { code?: string }).code ?? '';
          }
          await c.query('ROLLBACK TO SAVEPOINT move_tenant_attempt');
          expect(
            code === '42501' || /row-level security/.test(message),
            `${name}: tenant_id change was not refused (code ${code || 'none'})`,
          ).toBe(true);
          expect(await snapshot(), `${name}: tenant B row changed`).toEqual(before);
        });
      }
    });
  });
});
