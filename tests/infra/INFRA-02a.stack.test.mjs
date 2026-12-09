// INFRA-02a stack tests (@api, @worker): run against the real local stack on the Mac mini, one test
// per scenario in docs/stories/INFRA-02a.md. NOT part of `pnpm verify` (needs Docker, Ollama, arm64).
// Run: pnpm test:stack  (= node --test tests/infra/INFRA-02a.stack.test.mjs)
// Needs: node 26, docker compose, a .env copied from .env.example. No npm dependencies: the S3 client
// is a small SigV4 query-string signer built on node:crypto, so it exercises SeaweedFS directly (no api).
// Set INFRA02A_COLD_START=1 to run `pnpm stack:down` first (volumes are kept) for a true cold start.
import { spawnSync } from 'node:child_process';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const ROOT = resolve(import.meta.dirname, '..', '..');
if (existsSync(resolve(ROOT, '.env'))) process.loadEnvFile(resolve(ROOT, '.env'));

/** Runs a command in the repo root; never throws, returns status, stdout and stderr as text. */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', env: process.env, ...opts });
  return { status: r.status, out: r.stdout ?? '', err: r.stderr ?? '', error: r.error };
}
const tail = (r) =>
  `${r.error?.message ?? ''}${(r.err || r.out).trim().split('\n').slice(-3).join(' | ')}`;

/** Services of the running compose project, from `docker compose ps -a` (one JSON object per line). */
function composePs() {
  const r = run('docker', ['compose', 'ps', '-a', '--format', 'json']);
  assert.equal(r.status, 0, `docker compose ps failed: ${tail(r)}`);
  return r.out
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** Fails fast with a useful message when the stack was not started (the tests below need it up). */
function requireRunningStack() {
  const running = composePs().filter((c) => c.State === 'running');
  assert.ok(running.length > 0, 'the stack is not running: pnpm stack:up has not succeeded');
  return running;
}

/** Name of the compose service whose image matches, so tests do not depend on service names. */
function serviceByImage(pattern) {
  const hit = composePs().find((c) => pattern.test(c.Image));
  assert.ok(hit, `no compose service with an image matching ${pattern}`);
  return hit.Service;
}

// ---------------------------------------------------------------------------------------------
// Scenario: One command starts the infrastructure
// ---------------------------------------------------------------------------------------------
describe('@INFRA-02a @api One command starts the infrastructure', () => {
  test(
    '@INFRA-02a pnpm stack:up leaves Postgres 18, Valkey 9, SeaweedFS, Mailpit, Ollama and otel-lgtm healthy within 180 s',
    {
      timeout: 240_000,
    },
    () => {
      if (process.env.INFRA02A_COLD_START === '1') run('pnpm', ['stack:down']);
      const t0 = Date.now();
      const up = run('pnpm', ['stack:up'], { timeout: 200_000 });
      const seconds = (Date.now() - t0) / 1000;
      assert.equal(up.status, 0, `pnpm stack:up failed (exit ${up.status}): ${tail(up)}`);
      assert.ok(
        seconds <= 180,
        `stack took ${seconds.toFixed(0)} s to become healthy, limit is 180 s`,
      );

      const containers = composePs();
      const expected = [
        ['Postgres 18', /postgres:18/],
        ['Valkey 9', /valkey:9/],
        ['SeaweedFS', /seaweedfs/],
        ['Mailpit', /mailpit/],
        ['Ollama', /ollama/],
        ['grafana/otel-lgtm', /grafana\/otel-lgtm/],
      ];
      for (const [label, image] of expected) {
        const c = containers.find((x) => image.test(x.Image));
        assert.ok(
          c,
          `no container for ${label}; found: ${containers.map((x) => x.Image).join(', ')}`,
        );
        assert.equal(c.State, 'running', `${label} is ${c.State}`);
        assert.equal(c.Health, 'healthy', `${label} health is "${c.Health}", expected "healthy"`);
      }
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Scenario: Object storage is S3-compatible
// ---------------------------------------------------------------------------------------------
const PART_SIZE = 5 * 1024 * 1024; // S3's minimum part size
const FILE_SIZE = 6 * 1024 * 1024; // 6 MB, so exactly two parts

const enc = (s) =>
  encodeURIComponent(s).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

/**
 * Builds a SigV4 query-string presigned URL (UNSIGNED-PAYLOAD, path-style) for any method, from the
 * S3_* environment. Works for PUT bucket, multipart POSTs, part PUTs and GET, so one signer is enough.
 * `expires` is in seconds. `query` holds extra parameters such as uploadId or partNumber.
 */
function presign(method, key, { expires, query = {} }) {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  const region = process.env.S3_REGION || 'us-east-1';
  const url = new URL(S3_ENDPOINT);
  const path = `/${[S3_BUCKET, ...(key ? [key] : [])].map((p) => p.split('/').map(enc).join('/')).join('/')}`;
  const stamp = new Date().toISOString().replace(/[:-]|\.\d{3}/g, ''); // 20261209T040000Z
  const day = stamp.slice(0, 8);
  const scope = `${day}/${region}/s3/aws4_request`;
  const params = {
    ...query,
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${S3_ACCESS_KEY_ID}/${scope}`,
    'X-Amz-Date': stamp,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': 'host',
  };
  const canonicalQuery = Object.keys(params)
    .sort()
    .map((k) => `${enc(k)}=${enc(params[k])}`)
    .join('&');
  const canonical = [
    method,
    path,
    canonicalQuery,
    `host:${url.host}\n`,
    'host',
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const toSign = [
    'AWS4-HMAC-SHA256',
    stamp,
    scope,
    createHash('sha256').update(canonical).digest('hex'),
  ].join('\n');
  const signingKey = hmac(
    hmac(hmac(hmac(`AWS4${S3_SECRET_ACCESS_KEY}`, day), region), 's3'),
    'aws4_request',
  );
  const signature = createHmac('sha256', signingKey).update(toSign).digest('hex');
  return `${url.origin}${path}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

describe('@INFRA-02a @api Object storage is S3-compatible', () => {
  test(
    '@INFRA-02a a 6 MB file uploaded in two 5 MB-part multipart pieces is stored byte for byte and the presigned download expires',
    {
      timeout: 120_000,
    },
    async () => {
      requireRunningStack();
      for (const v of [
        'S3_ENDPOINT',
        'S3_BUCKET',
        'S3_ACCESS_KEY_ID',
        'S3_SECRET_ACCESS_KEY',
        'S3_PRESIGN_EXPIRES_SECONDS',
      ]) {
        assert.ok(process.env[v], `${v} is not set in .env`);
      }
      const defaultExpiry = Number(process.env.S3_PRESIGN_EXPIRES_SECONDS);
      assert.ok(
        Number.isInteger(defaultExpiry) && defaultExpiry > 0,
        'S3_PRESIGN_EXPIRES_SECONDS must be a positive integer',
      );

      // The bucket may or may not be pre-created by the stack: 200 (created) and 409 (exists) are both fine.
      const bucket = await fetch(presign('PUT', '', { expires: 60 }), { method: 'PUT' });
      assert.ok(
        [200, 409].includes(bucket.status),
        `bucket ${process.env.S3_BUCKET} unavailable: HTTP ${bucket.status}`,
      );

      const data = randomBytes(FILE_SIZE);
      const key = `infra02a/${randomBytes(6).toString('hex')}.bin`;

      // 1. start the multipart upload
      const start = await fetch(presign('POST', key, { expires: 60, query: { uploads: '' } }), {
        method: 'POST',
      });
      assert.equal(start.status, 200, `CreateMultipartUpload: HTTP ${start.status}`);
      const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await start.text())?.[1];
      assert.ok(uploadId, 'CreateMultipartUpload returned no UploadId');

      // 2. upload exactly two parts through presigned part URLs: 5 MB, then the remaining 1 MB
      const bodies = [data.subarray(0, PART_SIZE), data.subarray(PART_SIZE)];
      assert.equal(bodies.length, 2);
      const etags = [];
      for (const [i, body] of bodies.entries()) {
        const partUrl = presign('PUT', key, {
          expires: defaultExpiry,
          query: { partNumber: String(i + 1), uploadId },
        });
        const put = await fetch(partUrl, { method: 'PUT', body });
        assert.equal(put.status, 200, `UploadPart ${i + 1}: HTTP ${put.status}`);
        etags.push(put.headers.get('etag'));
        assert.ok(etags[i], `UploadPart ${i + 1} returned no ETag`);
      }

      // 3. complete the upload
      const xml = `<CompleteMultipartUpload>${etags.map((e, i) => `<Part><PartNumber>${i + 1}</PartNumber><ETag>${e}</ETag></Part>`).join('')}</CompleteMultipartUpload>`;
      const done = await fetch(presign('POST', key, { expires: 60, query: { uploadId } }), {
        method: 'POST',
        body: xml,
      });
      assert.equal(done.status, 200, `CompleteMultipartUpload: HTTP ${done.status}`);

      // 4. positive case first: a download with the default-expiry URL returns the same bytes
      const download = await fetch(presign('GET', key, { expires: defaultExpiry }));
      assert.equal(download.status, 200, `presigned GET: HTTP ${download.status}`);
      const got = Buffer.from(await download.arrayBuffer());
      assert.equal(got.length, FILE_SIZE, 'downloaded size differs from the uploaded 6 MB');
      assert.ok(got.equals(data), 'downloaded bytes differ from the uploaded bytes');

      // 5. expiry: a URL valid for 5 s works at once and is refused (403) after 10 s
      const short = presign('GET', key, { expires: 5 });
      const early = await fetch(short);
      assert.equal(early.status, 200, `5 s URL should work immediately, got HTTP ${early.status}`);
      await early.arrayBuffer();
      await sleep(10_000); // real time: the server enforces expiry with its own clock, so fake timers cannot help
      const late = await fetch(short);
      assert.equal(
        late.status,
        403,
        `5 s URL used after 10 s should be 403, got HTTP ${late.status}`,
      );
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Scenario: Build spend is visible (the @unit static half is in INFRA-02a.static.test.mjs; this is
// the "budget-gate can read it" half, which needs the running stack and Claude Code telemetry)
// ---------------------------------------------------------------------------------------------
describe('@INFRA-02a @api Build spend is visible (budget-gate query)', () => {
  test(
    '@INFRA-02a the otel-lgtm Prometheus on port 9090 returns a number for sum(claude_code_cost_usage_total)',
    {
      timeout: 30_000,
    },
    async () => {
      requireRunningStack();
      // Positive case first: 9090 must be the Prometheus inside otel-lgtm, not the old observability one.
      const lgtm = composePs().find((c) => /grafana\/otel-lgtm/.test(c.Image));
      assert.ok(lgtm, 'no grafana/otel-lgtm container in the compose project');
      assert.ok(
        (lgtm.Publishers ?? []).some((p) => p.PublishedPort === 9090),
        'grafana/otel-lgtm does not publish host port 9090',
      );

      const base = 'http://localhost:9090';
      const targets = await (await fetch(`${base}/api/v1/targets`)).json();
      const claude = targets.data.activeTargets.find((t) => String(t.scrapeUrl).includes(':9464'));
      assert.ok(claude, 'Prometheus has no scrape target for Claude Code telemetry on port 9464');
      assert.equal(
        claude.health,
        'up',
        `Claude Code target is ${claude.health}: ${claude.lastError}`,
      );

      // The exact query .claude/hooks/budget-gate.sh relies on (story "budget-gate can read it").
      const res = await fetch(
        `${base}/api/v1/query?query=${encodeURIComponent('sum(claude_code_cost_usage_total)')}`,
      );
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, 'success');
      assert.equal(
        body.data.result.length,
        1,
        'sum(claude_code_cost_usage_total) returned no series (is telemetry on?)',
      );
      const value = Number(body.data.result[0].value[1]);
      assert.ok(Number.isFinite(value), `result ${body.data.result[0].value[1]} is not a number`);
    },
  );
});

// ---------------------------------------------------------------------------------------------
// Scenario: Backups can be restored
// ---------------------------------------------------------------------------------------------
describe('@INFRA-02a @worker Backups can be restored', () => {
  const suffix = randomBytes(4).toString('hex');
  const schema = `infra02a_${suffix}`;
  const restoreDb = `infra02a_restore_${suffix}`;
  let pg; // { service, user, password, db }

  /** Runs SQL in the stack's Postgres through `docker compose exec`, so no host psql is needed. */
  function sql(db, statement) {
    const r = run('docker', [
      'compose',
      'exec',
      '-T',
      pg.service,
      'psql',
      '-X',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      pg.user,
      '-d',
      db,
      '-At',
      '-F',
      '|',
      '-c',
      statement,
    ]);
    assert.equal(r.status, 0, `psql failed on ${db}: ${tail(r)}`);
    return r.out.trim();
  }

  /** `schema.table|rows` for every base table in every non-system schema, as a sorted object. */
  function rowCounts(db) {
    const out = sql(
      db,
      `select table_schema || '.' || table_name,
              (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
         from information_schema.tables
        where table_type = 'BASE TABLE'
          and table_schema not in ('pg_catalog', 'information_schema')
          and table_schema not like 'pg_toast%' and table_schema not like 'pg_temp%'
        order by 1`,
    );
    return Object.fromEntries(
      out
        .split('\n')
        .filter(Boolean)
        .map((l) => l.split('|'))
        .map(([t, n]) => [t, Number(n)]),
    );
  }

  after(() => {
    if (!pg) return;
    sql(pg.db, `drop schema if exists ${schema} cascade`);
    sql(pg.db, `drop database if exists ${restoreDb} with (force)`);
  });

  test(
    '@INFRA-02a an encrypted backup is not plaintext and restores into a fresh database with identical row counts',
    {
      timeout: 180_000,
    },
    () => {
      requireRunningStack();
      const service = serviceByImage(/postgres:18/);
      const env = (name) =>
        run('docker', ['compose', 'exec', '-T', service, 'printenv', name]).out.trim();
      pg = {
        service,
        user: env('POSTGRES_USER') || 'postgres',
        password: env('POSTGRES_PASSWORD'),
        db: env('POSTGRES_DB') || env('POSTGRES_USER') || 'postgres',
      };

      // Synthetic source data (CLAUDE.md rule 7): two populated tables and one empty table.
      sql(pg.db, `create schema ${schema}`);
      sql(pg.db, `create table ${schema}.customers (id serial primary key, email text not null)`);
      sql(
        pg.db,
        `create table ${schema}.orders (id serial primary key, customer_id int references ${schema}.customers, note text)`,
      );
      sql(pg.db, `create table ${schema}.empty_table (id int)`);
      sql(
        pg.db,
        `insert into ${schema}.customers (email) select 'person' || g || '@example.com' from generate_series(1, 7) g`,
      );
      sql(
        pg.db,
        `insert into ${schema}.orders (customer_id, note) select (g % 7) + 1, 'marker-infra02a-order-' || g from generate_series(1, 23) g`,
      );

      const source = rowCounts(pg.db);
      assert.equal(
        source[`${schema}.customers`],
        7,
        'source customers should have 7 rows before backup',
      );
      assert.equal(
        source[`${schema}.orders`],
        23,
        'source orders should have 23 rows before backup',
      );
      assert.equal(source[`${schema}.empty_table`], 0);

      // Back up now; the script prints the file path (last non-empty stdout line).
      assert.ok(existsSync(resolve(ROOT, 'scripts/backup.sh')), 'scripts/backup.sh does not exist');
      const backup = run('bash', ['scripts/backup.sh'], { timeout: 120_000 });
      assert.equal(
        backup.status,
        0,
        `scripts/backup.sh failed (exit ${backup.status}): ${tail(backup)}`,
      );
      const file = backup.out.trim().split('\n').filter(Boolean).pop();
      assert.ok(file, 'scripts/backup.sh printed no file path');
      const path = resolve(ROOT, file);
      assert.ok(existsSync(path), `backup file ${file} does not exist`);

      // Positive case first: a real, non-empty file that is encrypted, not a plaintext pg_dump -Fc.
      const bytes = readFileSync(path);
      assert.ok(bytes.length > 0, 'backup file is empty');
      assert.notEqual(
        bytes.subarray(0, 5).toString('latin1'),
        'PGDMP',
        'backup starts with the PGDMP header: it is not encrypted',
      );
      assert.ok(
        bytes.subarray(0, 64).toString('latin1').startsWith('age-encryption.org/v1'),
        'backup is not an age file',
      );
      assert.ok(
        !bytes.includes('marker-infra02a-order-'),
        'synthetic row text found in the backup: plaintext leak',
      );

      // Restore into a fresh, empty database and compare counts for every table.
      sql(pg.db, `create database ${restoreDb}`);
      const url = `postgres://${enc(pg.user)}:${enc(pg.password)}@127.0.0.1:5432/${restoreDb}`;
      assert.ok(
        existsSync(resolve(ROOT, 'scripts/restore.sh')),
        'scripts/restore.sh does not exist',
      );
      const restore = run('bash', ['scripts/restore.sh', path, url], { timeout: 120_000 });
      assert.equal(
        restore.status,
        0,
        `scripts/restore.sh failed (exit ${restore.status}): ${tail(restore)}`,
      );

      const restored = rowCounts(restoreDb);
      assert.deepEqual(
        restored,
        source,
        'restored row counts differ from the source at backup time',
      );
    },
  );
});
