// INFRA-04 scenario 4, the part that runs in CI: the roles file written by infra/backup/globals.sql can be
// applied on a server that has none of the roles, and recreates the same roles and memberships.
// Real Postgres 18 on both sides; psql runs inside the containers so the SQL meets psql's own parser.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import {
  OWNER_ROLE,
  POSTGRES_IMAGE,
  startPostgres,
  withClient,
  type TestPostgres,
} from './__fixtures__/postgres';

const GLOBALS_SQL = fileURLToPath(new URL('../../../infra/backup/globals.sql', import.meta.url));
/** A role that exists only in the source, so the roles file must carry a membership the migration never makes. */
const PROBE_ROLE = 'infra04_probe';

let source: TestPostgres;
let target: StartedPostgreSqlContainer;

beforeAll(async () => {
  source = await startPostgres();
  target = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
}, 240_000);
afterAll(async () => {
  await target?.stop();
  await source?.stop();
});

/** The result of one psql run inside a container. */
interface PsqlResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

/**
 * Runs `psql -f <file>` inside `container` as its superuser, over the local socket, with `content` as the
 * file. psql needs a file here because the container's exec has no stdin; `-f file` and `-f -` read the
 * same script the same way. Never throws on a failing script: the caller reads `exitCode` and `stderr`.
 */
async function psqlFile(
  container: StartedPostgreSqlContainer,
  name: string,
  content: string,
  flags: string[],
): Promise<PsqlResult> {
  const path = `/tmp/${name}`;
  await container.copyContentToContainer([{ content, target: path, mode: 0o644 }]);
  return container.exec(
    [
      'psql',
      '-X',
      ...flags,
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      container.getUsername(),
      '-d',
      container.getDatabase(),
      '-f',
      path,
    ],
    { env: { PGPASSWORD: container.getPassword() } },
  );
}

/**
 * Every role the roles file is meant to carry: not a superuser, not built in. All the attributes the file
 * writes are listed, and the password hash is compared through md5 so a failure does not print it.
 */
const ROLES_SQL = `SELECT r.rolname || ' login=' || r.rolcanlogin || ' inherit=' || r.rolinherit
    || ' createrole=' || r.rolcreaterole || ' createdb=' || r.rolcreatedb
    || ' replication=' || r.rolreplication || ' bypassrls=' || r.rolbypassrls
    || ' connlimit=' || r.rolconnlimit || ' valid_until=' || coalesce(a.rolvaliduntil::text, 'none')
    || ' password=' || coalesce(md5(a.rolpassword), 'none') AS line
  FROM pg_roles r JOIN pg_authid a ON a.oid = r.oid
  WHERE NOT r.rolsuper AND r.rolname !~ '^pg_'
  ORDER BY r.rolname`;

/** Memberships between those roles, with the three options. The grantor is not carried by the file. */
const MEMBERSHIPS_SQL = `SELECT g.rolname || ' <- ' || m.rolname || ' admin=' || am.admin_option
    || ' inherit=' || am.inherit_option || ' set=' || am.set_option AS line
  FROM pg_auth_members am
  JOIN pg_roles g ON g.oid = am.roleid
  JOIN pg_roles m ON m.oid = am.member
  WHERE NOT g.rolsuper AND NOT m.rolsuper AND g.rolname !~ '^pg_' AND m.rolname !~ '^pg_'
  ORDER BY g.rolname, m.rolname`;

/** Runs a one-column query as the container superuser and returns the column. */
async function lines(container: StartedPostgreSqlContainer, sql: string): Promise<string[]> {
  return withClient(container.getConnectionUri(), async (c) => {
    const { rows } = await c.query<{ line: string }>(sql);
    return rows.map((r) => r.line);
  });
}

describe('@INFRA-04 A backup restores with its roles and grants', () => {
  test('@INFRA-04 the roles file applies on a server with none of the roles and recreates the same roles and memberships', async () => {
    // Given a fresh database migrated as the owner, so PostgreSQL itself records the owner's membership
    // rows for the two app roles it created (the rows that the file writes with boolean options).
    const url = await source.createDatabase();
    await source.migrateDatabase(url);
    // A membership with different options, so a swapped or dropped option cannot match by luck.
    // The probe is granted to the owner, never to an app role.
    await withClient(url, async (c) => {
      await c.query(`CREATE ROLE ${PROBE_ROLE} NOLOGIN`);
      await c.query(
        `GRANT ${PROBE_ROLE} TO ${OWNER_ROLE} WITH ADMIN FALSE, INHERIT TRUE, SET TRUE`,
      );
    });
    const sourceRoles = await lines(source.container, ROLES_SQL);
    const sourceMemberships = await lines(source.container, MEMBERSHIPS_SQL);
    // Guard against a vacuous test: the source has the roles, and memberships between non-superusers.
    expect(sourceRoles.map((l) => l.split(' ')[0])).toEqual([
      'helpdesk_api',
      'helpdesk_migrator',
      'helpdesk_worker',
      PROBE_ROLE,
    ]);
    expect(sourceMemberships.length).toBeGreaterThanOrEqual(3);
    expect(sourceMemberships).toContain(
      `${PROBE_ROLE} <- ${OWNER_ROLE} admin=false inherit=true set=true`,
    );
    expect(sourceMemberships.some((l) => l.startsWith('helpdesk_api <- '))).toBe(true);

    // When infra/backup/globals.sql runs on the source the way backup-run.sh runs it
    // (`psql -X -At -v ON_ERROR_STOP=1 -f globals.sql`; the output is what goes into age).
    const written = await psqlFile(
      source.container,
      'globals.sql',
      await readFile(GLOBALS_SQL, 'utf8'),
      ['-At'],
    );
    expect(written.exitCode, `globals.sql failed on the source: ${written.stderr}`).toBe(0);
    expect(written.stdout).toContain('-- end of helpdesk roles');

    // And that output is applied on a second, empty server the way scripts/restore.sh applies it
    // (`psql -X -q -1 -v ON_ERROR_STOP=1`: one transaction, stop at the first error).
    expect(
      await lines(target, ROLES_SQL),
      'the target server must start without these roles',
    ).toEqual([]);
    const applied = await psqlFile(target, 'roles.sql', written.stdout, ['-q', '-1']);
    expect(
      applied.exitCode,
      `the roles file was rejected on the empty server: ${applied.stderr.trim()}`,
    ).toBe(0);

    // Then the same non-superuser roles, with the same attributes, and the same memberships exist.
    expect(await lines(target, ROLES_SQL)).toEqual(sourceRoles);
    expect(await lines(target, MEMBERSHIPS_SQL)).toEqual(sourceMemberships);
  }, 240_000);
});
