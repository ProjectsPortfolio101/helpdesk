// INFRA-04 scenario 5 (@worker @security): the local stack migrates as the production-shape owner
// (architect answer C1). Runs against the real compose database on the Mac mini. NOT part of
// `pnpm verify` (needs Docker and the compose stack, like `pnpm test:stack`); the PR records one run.
// Run: node --test tests/infra/INFRA-04.db-setup.test.mjs
// Needs: the stack up (pnpm stack:up) and a .env with POSTGRES_MIGRATOR_PASSWORD (Mohsin adds it by
// hand, D88). This test reads .env itself, like INFRA-02a.stack.test.mjs; no agent writes it.
// The test adds three objects owned by the bootstrap login (a table, its sequence and a function) and
// drops them at the end, so "tables created earlier by the bootstrap login" holds on any stack state.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, describe, test } from 'node:test';

const ROOT = resolve(import.meta.dirname, '..', '..');
if (existsSync(resolve(ROOT, '.env'))) process.loadEnvFile(resolve(ROOT, '.env'));

const MIGRATOR = 'helpdesk_migrator';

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

describe('@INFRA-04 @worker @security The local stack migrates as the production-shape owner', () => {
  const suffix = randomBytes(4).toString('hex');
  const probe = {
    table: `infra04_probe_${suffix}`,
    sequence: `infra04_probe_${suffix}_id_seq`,
    fn: `infra04_fn_${suffix}`,
  };
  let live; // { service, user, db }

  /** psql through `docker compose exec` in the live stack's Postgres, as its bootstrap login. */
  function sql(statement) {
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

  /**
   * Everything the script is meant to settle, one sorted line per item: owner and privileges of the
   * database, of schema public and of every table, sequence and function in it, and the attributes of
   * helpdesk_migrator. The role's password hash is left out on purpose: it is salted, so setting the
   * same password twice writes a different hash. Whether the password works is checked by db:migrate.
   */
  function snapshot() {
    return sql(`
      select * from (
        select 'database|' || datname || '|' || pg_get_userbyid(datdba) || '|' || coalesce(datacl::text, '')
          from pg_database where datname = current_database()
        union all
        select 'schema|' || nspname || '|' || pg_get_userbyid(nspowner) || '|' || coalesce(nspacl::text, '')
          from pg_namespace where nspname = 'public'
        union all
        select 'relation|' || c.relname || '|' || c.relkind || '|' || pg_get_userbyid(c.relowner) || '|' || coalesce(c.relacl::text, '')
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind in ('r', 'p', 'S', 'v', 'm', 'f')
        union all
        select 'function|' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')|' || pg_get_userbyid(p.proowner) || '|' || coalesce(p.proacl::text, '')
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public'
        union all
        select 'role|' || rolname || '|' || rolsuper || rolbypassrls || rolcreaterole || rolcreatedb || rolcanlogin
          from pg_roles where rolname = '${MIGRATOR}'
      ) s(line) order by 1`);
  }

  function migrate() {
    return run('pnpm', ['--filter', '@helpdesk/db', 'db:migrate'], {
      timeout: 120_000,
      env: {
        ...process.env,
        MIGRATION_DATABASE_URL: `postgres://${MIGRATOR}:${encodeURIComponent(process.env.POSTGRES_MIGRATOR_PASSWORD)}@127.0.0.1:5432/${live.db}`,
      },
    });
  }

  after(() => {
    if (!live) return;
    sql(`drop table if exists public.${probe.table}`);
    sql(`drop function if exists public.${probe.fn}()`);
  });

  test(
    '@INFRA-04 db-setup.sh twice then db:migrate: helpdesk_migrator is NOSUPERUSER NOBYPASSRLS, owns the database and every table, sequence and function, and the second run changes nothing',
    { timeout: 300_000 },
    () => {
      // --- Given the compose database, whose tables were created earlier by the bootstrap login.
      const ps = run('docker', ['compose', 'ps', '-a', '--format', 'json']);
      assert.equal(ps.status, 0, `docker compose ps failed: ${tail(ps)}`);
      const container = ps.out
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
        .find((c) => /postgres:18/.test(c.Image) && c.State === 'running');
      assert.ok(container, 'the stack is not running: pnpm stack:up has not succeeded');
      const printenv = (name) =>
        run('docker', ['compose', 'exec', '-T', container.Service, 'printenv', name]).out.trim();
      live = {
        service: container.Service,
        user: printenv('POSTGRES_USER'),
        db: printenv('POSTGRES_DB'),
      };
      assert.ok(
        live.user && live.db,
        'cannot read POSTGRES_USER and POSTGRES_DB from the live Postgres',
      );
      assert.ok(
        process.env.POSTGRES_MIGRATOR_PASSWORD,
        'POSTGRES_MIGRATOR_PASSWORD is not set in .env (Mohsin adds it by hand, D88)',
      );

      sql(`create table public.${probe.table} (id serial primary key, note text)`);
      sql(`create function public.${probe.fn}() returns int language sql as 'select 1'`);
      const bootstrapOwned = sql(
        `select count(*) from pg_class where relname in ('${probe.table}', '${probe.sequence}') and pg_get_userbyid(relowner) = '${live.user}'`,
      );
      assert.equal(
        bootstrapOwned,
        '2',
        'set-up: the probe table and sequence must belong to the bootstrap login',
      );

      // --- When scripts/db-setup.sh runs twice and then pnpm db:migrate runs.
      const first = run('bash', ['scripts/db-setup.sh'], { timeout: 120_000 });
      assert.equal(
        first.status,
        0,
        `scripts/db-setup.sh failed (exit ${first.status}): ${tail(first)}`,
      );
      const afterFirst = snapshot();
      const second = run('bash', ['scripts/db-setup.sh'], { timeout: 120_000 });
      assert.equal(
        second.status,
        0,
        `scripts/db-setup.sh failed on its second run (exit ${second.status}): ${tail(second)}`,
      );
      const afterSecond = snapshot();
      const migrated = migrate();
      assert.equal(
        migrated.status,
        0,
        `pnpm db:migrate failed (exit ${migrated.status}): ${tail(migrated)}`,
      );

      // --- Then the login exists, is not a superuser and has no BYPASSRLS.
      assert.equal(
        sql(
          `select rolsuper || ' ' || rolbypassrls || ' ' || rolcreaterole || ' ' || rolcreatedb || ' ' || rolcanlogin from pg_roles where rolname = '${MIGRATOR}'`,
        ),
        'false false true false true',
        `${MIGRATOR} must be NOSUPERUSER NOBYPASSRLS CREATEROLE NOCREATEDB LOGIN`,
      );

      // --- And it owns the database and every table, sequence and function in schema public.
      assert.equal(
        sql(`select pg_get_userbyid(datdba) from pg_database where datname = current_database()`),
        MIGRATOR,
        'the database is not owned by helpdesk_migrator',
      );
      assert.equal(
        sql(`select pg_get_userbyid(nspowner) from pg_namespace where nspname = 'public'`),
        MIGRATOR,
        'schema public is not owned by helpdesk_migrator',
      );
      const notOwned = sql(`
        select 'relation ' || c.relname || ' (' || c.relkind || ') owned by ' || pg_get_userbyid(c.relowner)
          from pg_class c join pg_namespace n on n.oid = c.relnamespace
          where n.nspname = 'public' and c.relkind in ('r', 'p', 'S') and pg_get_userbyid(c.relowner) <> '${MIGRATOR}'
        union all
        select 'function ' || p.proname || ' owned by ' || pg_get_userbyid(p.proowner)
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
          where n.nspname = 'public' and pg_get_userbyid(p.proowner) <> '${MIGRATOR}'`);
      assert.equal(notOwned, '', `objects not owned by helpdesk_migrator:\n${notOwned}`);
      // Guard against a vacuous check: the three probes exist and are among the owned objects.
      assert.equal(
        sql(`select count(*) from (
          select 1 from pg_class where relname in ('${probe.table}', '${probe.sequence}')
          union all select 1 from pg_proc where proname = '${probe.fn}') x`),
        '3',
      );

      // --- And the migrations are up to date and the second run of the script changed nothing.
      assert.equal(
        Number(sql('select count(*) from public.schema_migration')),
        upMigrationCount(),
        'schema_migration does not record every migration file',
      );
      assert.equal(
        afterSecond,
        afterFirst,
        'the second run of scripts/db-setup.sh changed the database',
      );
      const again = migrate();
      assert.equal(again.status, 0, `a second pnpm db:migrate failed: ${tail(again)}`);
      assert.match(again.out, /Migrations are up to date\./);
    },
  );
});
