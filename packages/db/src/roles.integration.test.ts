// ARCH-01a scenario "The application role cannot bypass RLS": reads the catalog for the API and worker roles.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { closeDatabase, connectDatabase } from '@helpdesk/db/client';
import { migrate } from '@helpdesk/db/migrate';
import { ROLES } from '@helpdesk/db/roles';
import { OWNER_ROLE, startPostgres, withClient, type TestPostgres } from './__fixtures__/postgres';

let pgc: TestPostgres;
let url: string;

beforeAll(async () => {
  pgc = await startPostgres();
  url = await pgc.createDatabase();
  await pgc.migrateDatabase(url);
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

describe('@ARCH-01a The application role cannot bypass RLS: role membership', () => {
  const appRoles = [
    ['api', () => ROLES.api],
    ['worker', () => ROLES.worker],
  ] as const;

  /** Membership rows where `role` is the member (any granted role, whatever its attributes). */
  async function grantsTo(connectionString: string, role: string): Promise<string[]> {
    return withClient(connectionString, async (c) => {
      const { rows } = await c.query<{ granted: string }>(
        `SELECT g.rolname AS granted
           FROM pg_auth_members m
           JOIN pg_roles g ON g.oid = m.roleid
           JOIN pg_roles r ON r.oid = m.member
          WHERE r.rolname = $1`,
        [role],
      );
      return rows.map((r) => r.granted);
    });
  }

  describe.each(appRoles)('the %s role', (_label, getRole) => {
    test('@ARCH-01a is a member of no role after migrate()', async () => {
      expect(await grantsTo(url, getRole())).toEqual([]);
    });
  });

  /** Grantors recorded for `role`'s membership of `granted` (PostgreSQL 16+ keys each grant by grantor). */
  async function grantorsOf(
    connectionString: string,
    role: string,
    granted: string,
  ): Promise<string[]> {
    return withClient(connectionString, async (c) => {
      const { rows } = await c.query<{ grantor: string }>(
        `SELECT gr.rolname AS grantor
           FROM pg_auth_members m
           JOIN pg_roles g ON g.oid = m.roleid
           JOIN pg_roles r ON r.oid = m.member
           JOIN pg_roles gr ON gr.oid = m.grantor
          WHERE r.rolname = $1 AND g.rolname = $2`,
        [role, granted],
      );
      return rows.map((r) => r.grantor);
    });
  }

  test('@ARCH-01a migrate() removes a pre-existing membership that the owner granted', async () => {
    const preGranted = 'arch01a_owner_pre';
    const fresh = await pgc.createDatabase();
    // Roles are cluster-wide; drop a leftover of an earlier run as the superuser, never with a bare REVOKE.
    const dropPreGranted = () =>
      withClient(fresh, async (c) => {
        await c.query(`DROP ROLE IF EXISTS ${preGranted}`);
      });
    await dropPreGranted();
    try {
      // Granted by the owner itself, the one login that migration 0001 can later revoke as grantor.
      // `beforeAll` already created both app roles as the owner, so the owner may grant to them.
      await withClient(pgc.ownerUrl(fresh), async (c) => {
        await c.query(`CREATE ROLE ${preGranted} NOLOGIN`);
        for (const role of [ROLES.api, ROLES.worker]) {
          await c.query(`GRANT ${preGranted} TO ${role}`);
        }
      });
      // Guard: the setup really created the state, and the owner is the recorded grantor.
      for (const role of [ROLES.api, ROLES.worker]) {
        expect(await grantsTo(fresh, role), `${role} was not made a member`).toContain(preGranted);
        expect(await grantorsOf(fresh, role, preGranted)).toEqual([OWNER_ROLE]);
      }
      await migrate(pgc.ownerUrl(fresh));
      for (const role of [ROLES.api, ROLES.worker]) {
        expect(await grantsTo(fresh, role), `${role} is still a member after migrate()`).toEqual(
          [],
        );
      }
    } finally {
      await dropPreGranted();
    }
  });

  test('@ARCH-01a migrate() fails closed on a pre-existing membership the owner cannot revoke', async () => {
    const bypass = 'arch01a_bypass_pre';
    const fresh = await pgc.createDatabase();
    // Granted by the superuser, so the owner is not the grantor and may not revoke it.
    await withClient(fresh, async (c) => {
      await c.query(`DROP ROLE IF EXISTS ${bypass}`);
      const { rows } = await c.query<{ rolname: string }>(
        `SELECT rolname FROM pg_roles WHERE rolname = ANY($1)`,
        [[ROLES.api, ROLES.worker]],
      );
      // `beforeAll` already created both app roles as the owner; do not create them here.
      expect(rows.map((r) => r.rolname).sort((a, b) => a.localeCompare(b))).toEqual(
        [ROLES.api, ROLES.worker].sort((a, b) => a.localeCompare(b)),
      );
      await c.query(`CREATE ROLE ${bypass} NOLOGIN BYPASSRLS`);
      for (const role of [ROLES.api, ROLES.worker]) {
        await c.query(`GRANT ${bypass} TO ${role}`);
      }
    });
    try {
      // Guard: the dangerous state exists and the owner did not grant it.
      for (const role of [ROLES.api, ROLES.worker]) {
        expect(await grantsTo(fresh, role)).toContain(bypass);
        expect(await grantorsOf(fresh, role, bypass)).not.toContain(OWNER_ROLE);
      }

      // 1. The migration stops with PostgreSQL's own refusal (42501), not a generic error.
      const failure = await migrate(pgc.ownerUrl(fresh)).then(
        () => undefined,
        (error: unknown) => error,
      );
      expect(failure, 'migrate() resolved but must refuse').toBeInstanceOf(Error);
      expect((failure as Error).message).toMatch(
        /Migration 0001_roles-and-extensions failed and was rolled back: permission denied to revoke role "arch01a_bypass_pre"/,
      );
      expect(((failure as Error).cause as { code?: string } | undefined)?.code).toBe('42501');

      // 2. Nothing was revoked.
      for (const role of [ROLES.api, ROLES.worker]) {
        expect(await grantsTo(fresh, role), `${role} lost its membership`).toContain(bypass);
      }

      // 3. Nothing was applied: no migration is recorded and 0001's function was rolled back with it.
      await withClient(fresh, async (c) => {
        const applied = await c.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM public.schema_migration`,
        );
        expect(applied.rows[0]?.n).toBe(0);
        const fn = await c.query<{ fn: string | null }>(
          `SELECT to_regproc('public.set_updated_at')::text AS fn`,
        );
        expect(fn.rows[0]?.fn).toBeNull();
      });

      // 4. Second line of defence: the app refuses to start as a role that holds any membership.
      try {
        await expect(connectDatabase({ connectionString: pgc.appUrl(fresh) })).rejects.toThrow(
          /Refusing to connect/,
        );
      } finally {
        await closeDatabase();
      }
    } finally {
      await withClient(fresh, async (c) => {
        for (const role of [ROLES.api, ROLES.worker]) {
          await c.query(`REVOKE ${bypass} FROM ${role}`);
        }
        await c.query(`DROP ROLE ${bypass}`);
      });
    }
  });

  describe('connectDatabase() refuses a role that can reach a privileged role', () => {
    const password = 'arch01a-test-only';
    const cases = [
      ['a member of a BYPASSRLS role', 'arch01a_m_bypass', 'arch01a_g_bypass', 'NOLOGIN BYPASSRLS'],
      ['a member of a superuser role', 'arch01a_m_super', 'arch01a_g_super', 'NOLOGIN SUPERUSER'],
    ] as const;

    test.each(cases)(
      '@ARCH-01a refuses to connect as %s that owns no table',
      async (_label, member, granted, attrs) => {
        await withClient(url, async (c) => {
          await c.query(`CREATE ROLE ${granted} ${attrs}`);
          await c.query(
            `CREATE ROLE ${member} LOGIN PASSWORD '${password}' NOSUPERUSER NOBYPASSRLS`,
          );
          await c.query(`GRANT ${granted} TO ${member}`);
        });
        try {
          const memberUrl = new URL(url);
          memberUrl.username = member;
          memberUrl.password = password;
          await expect(connectDatabase({ connectionString: memberUrl.toString() })).rejects.toThrow(
            /Refusing to connect/,
          );
        } finally {
          await closeDatabase();
          await withClient(url, async (c) => {
            await c.query(`DROP ROLE ${member}`);
            await c.query(`DROP ROLE ${granted}`);
          });
        }
      },
    );
  });
});
