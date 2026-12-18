// INFRA-04 scenario 2: migrate() refuses a login that bypasses row-level security, before it takes the
// advisory lock or creates anything (ADR 0002, "Migrations under forced RLS"). Real Postgres 18.
// Round 1 of the fix loop adds the logins whose own flags look safe but that act as a bypass role:
// one that switched its role at connection start, and one that may switch into such a role.
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { migrate } from '@helpdesk/db/migrate';
import {
  OWNER_ROLE,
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

/** Roles a test created, with a database they may own objects in, so afterEach can drop them. */
const created: { url: string; roles: string[] }[] = [];

/**
 * Drops every role the test created. Roles are cluster-wide and would outlive the database, so each
 * is stripped of what it owns first (a login that owns a database or tables cannot be dropped).
 */
afterEach(async () => {
  while (created.length > 0) {
    const entry = created.pop();
    if (!entry) break;
    await withClient(entry.url, async (c) => {
      for (const role of entry.roles) {
        const id = c.escapeIdentifier(role);
        await c.query(`REASSIGN OWNED BY ${id} TO ${OWNER_ROLE}`);
        await c.query(`DROP OWNED BY ${id}`);
        await c.query(`DROP ROLE ${id}`);
      }
    });
  }
});

/** Everything `prepare` hands back for one row of the outline. */
interface Attempt {
  /** The connection string `migrate()` is given. */
  loginUrl: string;
  /** Environment variables set only while `migrate()` and the set-up check run (libpq style, e.g. PGOPTIONS). */
  env?: Record<string, string> | undefined;
  /** Makes the login legitimate (or picks the legitimate owner) and returns the string to migrate with. */
  control: () => Promise<string>;
}

/** Runs `fn` with `env` set, then restores the environment, so a variable never leaks into another test. */
async function withEnv<T>(
  env: Record<string, string> | undefined,
  fn: () => Promise<T>,
): Promise<T> {
  for (const [key, value] of Object.entries(env ?? {})) vi.stubEnv(key, value);
  try {
    return await fn();
  } finally {
    vi.unstubAllEnvs();
  }
}

/** Builds a connection string for `name` with the test password on the server and database of `url`. */
function loginUrlFor(url: string, name: string): string {
  const login = new URL(url);
  login.username = name;
  login.password = TEST_PASSWORD;
  return login.toString();
}

/** A login with the owner's attributes (CREATEROLE, since migration 0001 creates roles) plus `attributes`. */
async function createLogin(url: string, name: string, attributes: string): Promise<string> {
  created.push({ url, roles: [name] });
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
  return loginUrlFor(url, name);
}

/** A row where the login itself carries the dangerous attribute. */
function plainLogin(name: string, attributes: string) {
  return async (url: string): Promise<Attempt> => ({
    loginUrl: await createLogin(url, name, attributes),
    control: () => Promise.resolve(pgc.ownerUrl(url)),
  });
}

/**
 * A row where the superuser connects but its role is switched to the owner before the first query:
 * `current_user` is the safe-looking owner, `session_user` is the superuser. `viaEnvironment` picks how
 * the switch is requested: the `options` parameter of the URL, or the PGOPTIONS environment variable.
 */
function switchedAtStart(viaEnvironment: boolean) {
  const options = `-c role=${OWNER_ROLE}`;
  return async (url: string): Promise<Attempt> => {
    const login = new URL(url);
    if (!viaEnvironment) login.search = `?options=-c%20role%3D${OWNER_ROLE}`;
    const env = viaEnvironment ? { PGOPTIONS: options } : undefined;
    // Guard against a vacuous test: the session really is a superuser acting as the owner.
    const who = await withEnv(env, () =>
      withClient(login.toString(), async (c) => {
        const { rows } = await c.query<{ acting: string; login: string; login_is_super: boolean }>(
          `SELECT current_user AS acting, session_user AS login,
                  (SELECT rolsuper FROM pg_roles WHERE rolname = session_user) AS login_is_super`,
        );
        return rows[0];
      }),
    );
    expect(who?.acting).toBe(OWNER_ROLE);
    expect(who?.login_is_super).toBe(true);
    return {
      loginUrl: login.toString(),
      env,
      control: () => Promise.resolve(pgc.ownerUrl(url)),
    };
  };
}

/**
 * A row where the login is not a superuser and has no BYPASSRLS, but may SET ROLE into a role that has
 * `targetAttributes`. It owns its database so that, if the guard lets it through, it really migrates.
 * The control removes the right to switch and migrates with the very same login.
 */
function mayAssumeRole(name: string, targetAttributes: string) {
  return async (url: string): Promise<Attempt> => {
    const target = `${name}_target`;
    created.push({ url, roles: [name, target] });
    await withClient(url, async (c) => {
      const id = (role: string) => c.escapeIdentifier(role);
      await c.query(`CREATE ROLE ${id(target)} NOLOGIN ${targetAttributes}`);
      await c.query(
        `CREATE ROLE ${id(name)} LOGIN PASSWORD ${c.escapeLiteral(TEST_PASSWORD)} CREATEROLE NOSUPERUSER NOBYPASSRLS`,
      );
      await c.query(`GRANT ${id(target)} TO ${id(name)} WITH SET TRUE`);
      const db = await c.query<{ name: string }>('SELECT current_database() AS name');
      await c.query(`ALTER DATABASE ${id(db.rows[0]?.name ?? '')} OWNER TO ${id(name)}`);
      // Guard against a vacuous test: the login looks safe on its own but can become the dangerous role.
      const { rows } = await c.query<{
        own_flags_safe: boolean;
        can_set: boolean;
        target_dangerous: boolean;
      }>(
        `SELECT NOT (l.rolsuper OR l.rolbypassrls) AS own_flags_safe,
                pg_has_role(l.oid, t.oid, 'SET') AS can_set,
                t.rolsuper OR t.rolbypassrls AS target_dangerous
           FROM pg_roles l, pg_roles t WHERE l.rolname = $1 AND t.rolname = $2`,
        [name, target],
      );
      expect(rows[0]).toEqual({ own_flags_safe: true, can_set: true, target_dangerous: true });
    });
    return {
      loginUrl: loginUrlFor(url, name),
      control: async () => {
        await withClient(url, async (c) => {
          await c.query(`REVOKE ${c.escapeIdentifier(target)} FROM ${c.escapeIdentifier(name)}`);
        });
        return loginUrlFor(url, name);
      },
    };
  };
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
    ['is a superuser', plainLogin('infra04_super', 'SUPERUSER')],
    ['has BYPASSRLS', plainLogin('infra04_bypass', 'NOSUPERUSER BYPASSRLS')],
    ['switched its role at connection start (startup parameter)', switchedAtStart(false)],
    ['switched its role at connection start (environment)', switchedAtStart(true)],
    ['can assume a superuser role', mayAssumeRole('infra04_hop_super', 'SUPERUSER')],
    ['can assume a BYPASSRLS role', mayAssumeRole('infra04_hop_bypass', 'NOSUPERUSER BYPASSRLS')],
  ] as const)(
    '@INFRA-04 a login that %s: migrate() stops with the refusal and applies nothing',
    async (_kind, prepare) => {
      const url = await pgc.createDatabase();
      const attempt = await prepare(url);

      const failure = await withEnv(attempt.env, () =>
        migrate(attempt.loginUrl).then(
          () => undefined,
          (error: unknown) => error,
        ),
      );

      expect(failure, 'migrate() must refuse this login').toBeInstanceOf(Error);
      expect((failure as Error).message.startsWith(REFUSAL)).toBe(true);
      // Applies nothing: no application table, no schema_migration, no extension.
      expect(await whatExists(url)).toEqual({
        relations: [],
        schemaMigration: null,
        extensions: [],
      });

      // Control: the refusal is about the login. A legitimate login migrates the same database.
      await migrate(await attempt.control());
      const after = await whatExists(url);
      expect(after.schemaMigration).toBe('schema_migration');
      expect(after.relations).toContain('ticket');
    },
  );
});
