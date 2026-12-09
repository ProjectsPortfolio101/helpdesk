// ARCH-01b scenario "History and audit are append-only": as each application role, UPDATE and DELETE
// on ticket_event and audit_event must raise 42501, while INSERT still works (positive control).
// Generic over columns: depends only on `id` and `tenant_id`, plus one text or jsonb column to change.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type pg from 'pg';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';
import { seedTwoTenants } from '@helpdesk/db/seed';
import { APPEND_ONLY_TABLES } from '@helpdesk/db/tables';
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

beforeAll(async () => {
  pgc = await startPostgres();
  url = await pgc.createDatabase();
  await migrate(url);
  ({ tenantA } = await seedTwoTenants(url));
}, 180_000);
afterAll(async () => {
  await pgc?.stop();
});

const roles = [
  ['api', () => ROLES.api],
  ['worker', () => ROLES.worker],
] as const;
const tables = ['ticket_event', 'audit_event'] as const;

/** Reads tenant A's seed row as the calling role (so an invisible row fails here, not later). */
async function readSeedRow(c: pg.Client, name: string): Promise<{ id: string; json: string }> {
  const { rows } = await c.query<{ id: string; json: string }>(
    `SELECT id::text AS id, row_to_json(t)::text AS json FROM ${table(c, name)} t
     WHERE tenant_id = $1 ORDER BY id LIMIT 1`,
    [tenantA],
  );
  const row = rows[0];
  if (row === undefined) throw new Error(`No ${name} row visible to the role for tenant A`);
  return row;
}

/** A column we can overwrite to attempt tampering: first text column, else first jsonb column. */
async function tamperColumn(
  c: pg.Client,
  name: string,
): Promise<{ column: string; value: string }> {
  const { rows } = await c.query<{ column_name: string; data_type: string }>(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1
       AND column_name NOT IN ('id', 'tenant_id') AND data_type IN ('text', 'jsonb')
     ORDER BY (data_type = 'text') DESC, ordinal_position LIMIT 1`,
    [name],
  );
  const col = rows[0];
  if (col === undefined) throw new Error(`${name} has no text or jsonb column to try changing`);
  return {
    column: col.column_name,
    value: col.data_type === 'jsonb' ? '{"tampered":true}' : 'tampered',
  };
}

/** Runs a statement expected to be refused; returns the Postgres error code (undefined if it ran). */
async function sqlState(
  c: pg.Client,
  text: string,
  values: unknown[],
): Promise<string | undefined> {
  try {
    await c.query(text, values);
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
}

describe.each(roles)('@ARCH-01b History and audit are append-only (%s role)', (_label, getRole) => {
  test.each(tables)(
    '@ARCH-01b positive control: can INSERT into %s in its own tenant',
    async (name) => {
      await asRole(url, getRole(), tenantA, async (c) => {
        const seed = await readSeedRow(c, name);
        const { rows: cols } = await c.query<{ column_name: string }>(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = $1 AND column_name <> 'id'
             AND is_generated = 'NEVER' AND is_identity = 'NO'`,
          [name],
        );
        const list = cols.map((x) => c.escapeIdentifier(x.column_name)).join(', ');
        const res = await c.query(
          `INSERT INTO ${table(c, name)} (${list}) SELECT ${list} FROM ${table(c, name)} WHERE id = $1`,
          [seed.id],
        );
        expect(res.rowCount).toBe(1);
      });
    },
  );

  describe.each([
    ['ticket_event', 'update'],
    ['ticket_event', 'delete'],
    ['audit_event', 'update'],
    ['audit_event', 'delete'],
  ] as const)('@ARCH-01b %s %s', (name, change) => {
    test(`@ARCH-01b the database refuses ${change} on ${name} with 42501 and the row is unchanged`, async () => {
      const role = getRole();
      const before = await asRole(url, role, tenantA, (c) => readSeedRow(c, name));

      const code = await asRole(url, role, tenantA, async (c) => {
        if (change === 'delete') {
          return sqlState(c, `DELETE FROM ${table(c, name)} WHERE id = $1`, [before.id]);
        }
        const { column, value } = await tamperColumn(c, name);
        return sqlState(
          c,
          `UPDATE ${table(c, name)} SET ${c.escapeIdentifier(column)} = $2 WHERE id = $1`,
          [before.id, value],
        );
      });
      // undefined means the statement ran (zero rows or not): that is not a refusal.
      expect(code).toBe('42501');

      const after = await asRole(url, role, tenantA, (c) => readSeedRow(c, name));
      expect(after).toEqual(before);
    });
  });
});

/**
 * Catalog check (Mohsin, 9 Dec 2026): the privileges are absent, not just refused in the cases
 * above. Covers table and column level, so a column-level UPDATE grant cannot slip in.
 */
describe.each(roles)(
  '@ARCH-01b App role privileges on append-only tables (%s role)',
  (_label, getRole) => {
    test('@ARCH-01b the append-only list is exactly ticket_event and audit_event', () => {
      expect([...APPEND_ONLY_TABLES]).toEqual(['ticket_event', 'audit_event']);
    });

    test.each(['UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'])(
      '@ARCH-01b holds no table-level %s privilege on any append-only table',
      async (privilege) => {
        await withClient(url, async (c) => {
          for (const name of APPEND_ONLY_TABLES) {
            const { rows } = await c.query<{ has: boolean }>(
              `SELECT has_table_privilege($1::name, $2::regclass, $3::text) AS has`,
              [getRole(), table(c, name), privilege],
            );
            expect(rows[0]?.has, `${getRole()} has ${privilege} on ${name}`).toBe(false);
          }
        });
      },
    );

    test('@ARCH-01b holds no column-level UPDATE privilege on any append-only table', async () => {
      await withClient(url, async (c) => {
        for (const name of APPEND_ONLY_TABLES) {
          // True if any column (or the whole table) is updatable, so false covers both levels.
          const any = await c.query<{ has: boolean }>(
            `SELECT has_any_column_privilege($1::name, $2::regclass, 'UPDATE') AS has`,
            [getRole(), table(c, name)],
          );
          expect(any.rows[0]?.has, `${getRole()} has a column UPDATE on ${name}`).toBe(false);
          const listed = await c.query(
            `SELECT column_name FROM information_schema.column_privileges
             WHERE grantee = $1 AND table_schema = 'public' AND table_name = $2
               AND privilege_type = 'UPDATE'`,
            [getRole(), name],
          );
          expect(listed.rows, `${getRole()} column UPDATE grants on ${name}`).toHaveLength(0);
        }
      });
    });

    test('@ARCH-01b holds no column-level REFERENCES privilege on any append-only table', async () => {
      await withClient(url, async (c) => {
        for (const name of APPEND_ONLY_TABLES) {
          // Same shape as the UPDATE check: a column-level REFERENCES grant would let the role
          // pin rows with a foreign key from a table it controls.
          const any = await c.query<{ has: boolean }>(
            `SELECT has_any_column_privilege($1::name, $2::regclass, 'REFERENCES') AS has`,
            [getRole(), table(c, name)],
          );
          expect(any.rows[0]?.has, `${getRole()} has a column REFERENCES on ${name}`).toBe(false);
          const listed = await c.query(
            `SELECT column_name FROM information_schema.column_privileges
             WHERE grantee = $1 AND table_schema = 'public' AND table_name = $2
               AND privilege_type = 'REFERENCES'`,
            [getRole(), name],
          );
          expect(listed.rows, `${getRole()} column REFERENCES grants on ${name}`).toHaveLength(0);
        }
      });
    });

    test('@ARCH-01b still holds SELECT and INSERT on every append-only table', async () => {
      await withClient(url, async (c) => {
        for (const name of APPEND_ONLY_TABLES) {
          for (const privilege of ['SELECT', 'INSERT']) {
            const { rows } = await c.query<{ has: boolean }>(
              `SELECT has_table_privilege($1::name, $2::regclass, $3::text) AS has`,
              [getRole(), table(c, name), privilege],
            );
            expect(rows[0]?.has, `${getRole()} lacks ${privilege} on ${name}`).toBe(true);
          }
        }
      });
    });
  },
);
