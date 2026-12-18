// INFRA-04 scenario 4 (@worker): a backup restores with its roles and grants (follow-up A1, INFRA-02a
// code review finding 2). Runs against the real local stack on the Mac mini and a second, throw-away
// Postgres 18 container that has no application roles. NOT part of `pnpm verify` (needs Docker and the
// compose stack, like `pnpm test:stack`); the PR records one run.
// Run: node --test tests/infra/INFRA-04.backup.test.mjs
// Needs: the stack up (pnpm stack:up), a .env with POSTGRES_MIGRATOR_PASSWORD (Mohsin adds it by hand,
// D88) and BACKUP_AGE_* from INFRA-02a. This test reads .env itself, like INFRA-02a.stack.test.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { after, describe, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..', '..');

// The two helpers are TypeScript sources. They are loaded with a computed specifier on purpose: a
// literal `import ... from '....ts'` makes type-aware oxlint (tsgolint) pull this file into the
// TypeScript project, after which it type-checks every other tests/infra/*.mjs file too and reports
// ~500 "Promises must be awaited" errors for `node:test` calls that were never type-checked before.
// Node 26 strips the types natively, so the runtime behaviour is unchanged.
const loadTs = (relative) => import(pathToFileURL(resolve(ROOT, relative)).href);
const { migrate } = await loadTs('packages/db/src/migrate.ts');
const { expectNoCrossTenantRows, twoTenants } = await loadTs(
  'packages/testing/src/tenancy/two-tenants.ts',
);

if (existsSync(resolve(ROOT, '.env'))) process.loadEnvFile(resolve(ROOT, '.env'));

const APP_ROLES = ['helpdesk_api', 'helpdesk_worker'];
const MIGRATOR = 'helpdesk_migrator';
const enc = encodeURIComponent;

/** Runs a command in the repo root; never throws, returns status, stdout and stderr as text. */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', env: process.env, ...opts });
  return { status: r.status, out: r.stdout ?? '', err: r.stderr ?? '', error: r.error };
}
const tail = (r) =>
  `${r.error?.message ?? ''}${(r.err || r.out).trim().split('\n').slice(-3).join(' | ')}`;

/** Number of `NNNN_<slug>.sql` up migrations in packages/db/migrations (down files do not count). */
function upMigrationCount() {
  return readdirSync(resolve(ROOT, 'packages/db/migrations')).filter((f) =>
    /^\d{4}_[a-z0-9-]+\.sql$/.test(f),
  ).length;
}

/** psql through `docker compose exec` in the live stack's Postgres, as its bootstrap login. */
function liveSql(live, statement) {
  const r = run('docker', [
    'compose',
    'exec',
    '-T',
    live.service,
    'psql',
    '-X',
    '-v',
    'ON_ERROR_STOP=1',
    '-U',
    live.user,
    '-d',
    live.db,
    '-At',
    '-F',
    '|',
    '-c',
    statement,
  ]);
  assert.equal(r.status, 0, `psql failed on the live database: ${tail(r)}`);
  return r.out.trim();
}

/** psql inside the throw-away container, as its superuser `postgres`. */
function awaySql(away, db, statement) {
  const r = run('docker', [
    'exec',
    '-e',
    `PGPASSWORD=${away.password}`,
    away.name,
    'psql',
    '-X',
    '-v',
    'ON_ERROR_STOP=1',
    '-h',
    '127.0.0.1',
    '-U',
    'postgres',
    '-d',
    db,
    '-At',
    '-F',
    '|',
    '-c',
    statement,
  ]);
  assert.equal(r.status, 0, `psql failed on the throw-away server (${db}): ${tail(r)}`);
  return r.out.trim();
}

/** Table grants of the two app roles in `public`, one sorted line per grant. */
const GRANTS_SQL = `select grantee || ' ' || table_name || ' ' || privilege_type
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('helpdesk_api', 'helpdesk_worker')
  order by 1`;

/**
 * Memberships between non-superuser, non-built-in roles, one sorted line per grant with its three options
 * (the grantor is not part of the roles file). These are the rows the roles file writes as GRANT statements.
 */
const MEMBERSHIPS_SQL = `select g.rolname || ' <- ' || m.rolname || ' admin=' || am.admin_option
    || ' inherit=' || am.inherit_option || ' set=' || am.set_option
  from pg_auth_members am
  join pg_roles g on g.oid = am.roleid
  join pg_roles m on m.oid = am.member
  where not g.rolsuper and not m.rolsuper and g.rolname !~ '^pg_' and m.rolname !~ '^pg_'
  order by g.rolname, m.rolname`;

/** A NOLOGIN role this test creates on the live server when no membership exists, and drops afterwards. */
const PROBE_ROLE = 'infra04_probe';

describe('@INFRA-04 @worker A backup restores with its roles and grants', () => {
  const suffix = randomBytes(4).toString('hex');
  const restoreDb = `infra04_restore_${suffix}`;
  const away = { name: `infra04-away-${suffix}`, password: randomBytes(12).toString('hex') };
  const cleanups = [];
  let backupFile;
  let live;
  let probeCreated = false;

  after(async () => {
    for (const cleanup of cleanups.reverse()) await cleanup();
    run('docker', ['rm', '-f', '-v', away.name]);
    if (backupFile) rmSync(backupFile, { force: true });
    // The probe role lives in the live server's catalog, which a backup carries: never leave it behind.
    if (probeCreated) liveSql(live, `drop role if exists ${PROBE_ROLE}`);
  });

  /** Starts the second Postgres on the compose network and waits until it accepts TCP connections. */
  async function startThrowAwayServer(live) {
    const network = run('docker', [
      'inspect',
      '-f',
      '{{range $k, $v := .NetworkSettings.Networks}}{{$k}} {{end}}',
      live.containerId,
    ])
      .out.trim()
      .split(' ')[0];
    const image = run('docker', [
      'inspect',
      '-f',
      '{{.Config.Image}}',
      live.containerId,
    ]).out.trim();
    assert.ok(network && image, 'cannot read the network or image of the live Postgres container');
    const started = run('docker', [
      'run',
      '-d',
      '--name',
      away.name,
      '--network',
      network,
      '-e',
      `POSTGRES_PASSWORD=${away.password}`,
      '-p',
      '127.0.0.1::5432',
      image,
    ]);
    assert.equal(started.status, 0, `cannot start the throw-away Postgres: ${tail(started)}`);
    // Poll for the real condition: the image restarts Postgres once during first start-up.
    for (let attempt = 0; attempt < 60; attempt++) {
      const ready = run('docker', [
        'exec',
        away.name,
        'pg_isready',
        '-h',
        '127.0.0.1',
        '-U',
        'postgres',
      ]);
      if (ready.status === 0) {
        const mapped = run('docker', ['port', away.name, '5432/tcp']).out.trim().split('\n')[0];
        away.port = Number(mapped.split(':').pop());
        return;
      }
      await sleep(1000);
    }
    assert.fail('the throw-away Postgres did not become ready within 60 s');
  }

  test(
    '@INFRA-04 a backup restores into a server with no application roles, with the same grants, working isolation and helpdesk_migrator as owner',
    { timeout: 600_000 },
    async () => {
      // --- Given the stack and its migrated database (the story's own set-up path: db-setup, then migrate).
      const service = (() => {
        const ps = run('docker', ['compose', 'ps', '-a', '--format', 'json']);
        assert.equal(ps.status, 0, `docker compose ps failed: ${tail(ps)}`);
        const hit = ps.out
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
          .find((c) => /postgres:18/.test(c.Image) && c.State === 'running');
        assert.ok(hit, 'the stack is not running: pnpm stack:up has not succeeded');
        return hit;
      })();
      const printenv = (name) =>
        run('docker', ['compose', 'exec', '-T', service.Service, 'printenv', name]).out.trim();
      live = {
        service: service.Service,
        containerId: service.ID,
        user: printenv('POSTGRES_USER'),
        db: printenv('POSTGRES_DB'),
      };
      assert.ok(
        live.user && live.db,
        'cannot read POSTGRES_USER and POSTGRES_DB from the live Postgres',
      );
      const migratorPassword = process.env.POSTGRES_MIGRATOR_PASSWORD;
      assert.ok(
        migratorPassword,
        'POSTGRES_MIGRATOR_PASSWORD is not set in .env (Mohsin adds it by hand, D88)',
      );

      const setup = run('bash', ['scripts/db-setup.sh'], { timeout: 120_000 });
      assert.equal(
        setup.status,
        0,
        `scripts/db-setup.sh failed (exit ${setup.status}): ${tail(setup)}`,
      );
      const migrated = run('pnpm', ['--filter', '@helpdesk/db', 'db:migrate'], {
        timeout: 120_000,
        env: {
          ...process.env,
          MIGRATION_DATABASE_URL: `postgres://${MIGRATOR}:${enc(migratorPassword)}@127.0.0.1:5432/${live.db}`,
        },
      });
      assert.equal(
        migrated.status,
        0,
        `pnpm db:migrate failed (exit ${migrated.status}): ${tail(migrated)}`,
      );
      assert.equal(
        Number(liveSql(live, 'select count(*) from public.schema_migration')),
        upMigrationCount(),
        'the live database is not fully migrated',
      );
      const sourceGrants = liveSql(live, GRANTS_SQL).split('\n').filter(Boolean);
      for (const role of APP_ROLES) {
        assert.ok(
          sourceGrants.some((g) => g.startsWith(`${role} `)),
          `source: ${role} has no table grant, so a grants comparison would prove nothing`,
        );
      }

      // The roles file writes every membership as a GRANT with options. A source with no membership
      // between non-superusers would pass whatever that file wrote, so make sure one exists. PostgreSQL 16+
      // records the migrator's admin right over the app roles it created, so normally nothing is added;
      // the probe covers a server where that row is missing. It is granted to the migrator, never to an app role.
      if (liveSql(live, MEMBERSHIPS_SQL) === '') {
        probeCreated = true;
        liveSql(live, `create role ${PROBE_ROLE} nologin`);
        liveSql(live, `grant ${PROBE_ROLE} to ${MIGRATOR} with admin true`);
      }
      const sourceMemberships = liveSql(live, MEMBERSHIPS_SQL).split('\n').filter(Boolean);
      assert.ok(
        sourceMemberships.length >= 1,
        'source: no membership between non-superuser roles, so a memberships comparison would prove nothing',
      );

      // --- Given a backup taken by scripts/backup.sh.
      const startedAt = Date.now() - 1000;
      const backup = run('bash', ['scripts/backup.sh'], { timeout: 180_000 });
      assert.equal(
        backup.status,
        0,
        `scripts/backup.sh failed (exit ${backup.status}): ${tail(backup)}`,
      );
      backupFile = resolve(ROOT, backup.out.trim().split('\n').filter(Boolean).pop());
      assert.ok(existsSync(backupFile), `backup file ${backupFile} does not exist`);

      // Checkable rule (SEC-09): nothing written by the backup holds a readable role name.
      const written = readdirSync(dirname(backupFile))
        .map((f) => resolve(dirname(backupFile), f))
        .filter((f) => statSync(f).isFile() && statSync(f).mtimeMs >= startedAt);
      assert.ok(written.length >= 1, 'the backup folder has no file written by this backup');
      for (const file of written) {
        const bytes = readFileSync(file);
        for (const role of [...APP_ROLES, MIGRATOR]) {
          assert.ok(!bytes.includes(role), `${file} holds the readable role name ${role}`);
        }
      }

      // --- When scripts/restore.sh restores it into a new empty database on a server with no app roles.
      await startThrowAwayServer(live);
      const rolesBefore = awaySql(
        away,
        'postgres',
        `select count(*) from pg_roles where rolname in ('helpdesk_api', 'helpdesk_worker', '${MIGRATOR}')`,
      );
      assert.equal(rolesBefore, '0', 'the throw-away server already has application roles');
      awaySql(away, 'postgres', `create database ${restoreDb}`);
      const url = `postgres://postgres:${enc(away.password)}@${away.name}:5432/${restoreDb}`;
      const restore = run('bash', ['scripts/restore.sh', backupFile, url], { timeout: 300_000 });
      assert.equal(
        restore.status,
        0,
        `scripts/restore.sh failed (exit ${restore.status}): ${tail(restore)}`,
      );

      // --- Then helpdesk_api and helpdesk_worker exist with the same table grants as in the source.
      const roles = awaySql(
        away,
        restoreDb,
        `select rolname || ' super=' || rolsuper || ' bypass=' || rolbypassrls from pg_roles
          where rolname in ('helpdesk_api', 'helpdesk_worker') order by 1`,
      ).split('\n');
      assert.deepEqual(roles, [
        'helpdesk_api super=false bypass=false',
        'helpdesk_worker super=false bypass=false',
      ]);
      const restoredGrants = awaySql(away, restoreDb, GRANTS_SQL).split('\n').filter(Boolean);
      assert.deepEqual(
        restoredGrants,
        sourceGrants,
        'the restored table grants differ from the source',
      );

      // --- And the same memberships between those roles exist, with the same options.
      const restoredMemberships = awaySql(away, restoreDb, MEMBERSHIPS_SQL)
        .split('\n')
        .filter(Boolean);
      assert.deepEqual(
        restoredMemberships,
        sourceMemberships,
        'the restored role memberships differ from the source',
      );

      // --- And helpdesk_migrator owns the restored tables and migrate() has nothing to apply.
      const owners = awaySql(
        away,
        restoreDb,
        `select distinct tableowner from pg_tables where schemaname = 'public'`,
      ).split('\n');
      assert.deepEqual(
        owners,
        [MIGRATOR],
        'the restored tables are not all owned by helpdesk_migrator',
      );
      awaySql(away, restoreDb, `alter role ${MIGRATOR} password '${away.password}'`);
      const mapped = `127.0.0.1:${away.port}/${restoreDb}`;
      const migrationState = () =>
        awaySql(
          away,
          restoreDb,
          'select name || checksum || applied_at from public.schema_migration order by name',
        );
      const before = migrationState();
      assert.equal(
        before.split('\n').length,
        upMigrationCount(),
        'the restored schema_migration is incomplete',
      );
      await migrate(`postgres://${MIGRATOR}:${enc(away.password)}@${mapped}`);
      assert.equal(
        migrationState(),
        before,
        'migrate() applied or changed something after the restore',
      );

      // --- And helpdesk_api reads one workspace's rows and none of another's in the restored database.
      // Seeded after the restore, so the live local database is never written to by this test. What it
      // proves is that the restored grants and policies work for the app role, which is what A1 lost.
      awaySql(away, restoreDb, `alter role helpdesk_api password '${away.password}'`);
      const adminUrl = `postgres://postgres:${enc(away.password)}@${mapped}`;
      const appUrl = `postgres://helpdesk_api:${enc(away.password)}@${mapped}`;
      const stack = { adminUrl, appUrl, registerCleanup: (fn) => cleanups.push(fn) };
      // twoTenants() seeds tenants A and B as the throw-away superuser, then queries as helpdesk_api.
      const { a, b } = await twoTenants(stack);
      for (const table of ['ticket', 'user']) {
        await expectNoCrossTenantRows({ table, owner: a, intruder: b });
        await expectNoCrossTenantRows({ table, owner: b, intruder: a });
      }
    },
  );
});
