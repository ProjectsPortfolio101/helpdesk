// INFRA-02a static checks of docker-compose.yml and the Grafana "Build spend" dashboard JSON.
// Serves docs/stories/INFRA-02a.md scenarios "One command starts the infrastructure" (image and
// health-check rules) and "Build spend is visible" (@unit). Runs inside `pnpm verify`, so CI checks it.
// Needs: node and the `docker compose` plugin (to resolve the compose file; nothing is started).
// Run: node --test tests/infra/INFRA-02a.static.test.mjs
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

const ROOT = resolve(import.meta.dirname, '..', '..');
const COMPOSE = join(ROOT, 'docker-compose.yml');

/** The six infrastructure services the story names, matched by image repository (not service name). */
const REQUIRED = [
  { label: 'Postgres 18', image: /(^|\/)postgres:18([.-]|@|$)/ },
  { label: 'Valkey 9', image: /(^|\/)valkey:9([.-]|@|$)/ },
  { label: 'SeaweedFS', image: /seaweedfs/ },
  { label: 'Mailpit', image: /mailpit/ },
  { label: 'Ollama', image: /(^|\/)ollama:/ },
  { label: 'grafana/otel-lgtm', image: /grafana\/otel-lgtm:/ },
];

/**
 * Resolves docker-compose.yml to JSON with `docker compose config`, using .env.example for variable
 * interpolation (a clean clone has only that file). Throws a readable error if the file is missing
 * or invalid, so the failure names the missing behaviour and not a stack trace.
 */
function loadCompose() {
  assert.ok(existsSync(COMPOSE), 'docker-compose.yml does not exist at the repo root');
  const envExample = join(ROOT, '.env.example');
  assert.ok(existsSync(envExample), '.env.example does not exist (compose needs placeholders)');
  const out = execFileSync(
    'docker',
    ['compose', '--env-file', envExample, '-f', COMPOSE, 'config', '--format', 'json'],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
  const services = JSON.parse(out).services ?? {};
  assert.ok(Object.keys(services).length > 0, 'docker-compose.yml defines no services');
  return services;
}

/** `name:version@sha256:<64 hex>`; the tag may not be `latest`. */
const PINNED = /^[a-z0-9][a-z0-9./_-]*:(?!latest@)[A-Za-z0-9_][A-Za-z0-9._-]*@sha256:[0-9a-f]{64}$/;

/** Substitutes ${VAR}, $VAR and ${VAR:-default} from `vars`; returns null if a variable is unknown. */
function substitute(text, vars) {
  let unresolved = false;
  const out = text.replace(/\$\{(\w+)(?::?-([^}]*))?\}|\$(\w+)/g, (_m, a, def, b) => {
    const v = vars.get(a ?? b);
    if (v !== undefined && v !== '') return v;
    if (def !== undefined) return def;
    unresolved = true;
    return '';
  });
  return unresolved ? null : out;
}

/**
 * Checks every FROM line of a Dockerfile. Returns a list of failure messages (empty = all pinned).
 * A FROM passes when its image, after ARG substitution (compose `build.args` override defaults),
 * is `name:version@sha256:<64 hex>`, or names an earlier stage (that stage's own FROM is checked
 * on its own line), or is `scratch` (an empty image has no digest to pin).
 */
function unpinnedFroms(dockerfileText, buildArgs = {}) {
  const lines = dockerfileText
    .replace(/\\\r?\n/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
  const vars = new Map();
  const stages = new Set();
  const failures = [];
  let froms = 0;
  for (const line of lines) {
    const arg = /^ARG\s+(\w+)(?:=(.*))?$/i.exec(line);
    if (arg) {
      const value = buildArgs[arg[1]] ?? arg[2]?.replace(/^(["'])(.*)\1$/, '$2');
      if (value !== undefined) vars.set(arg[1], String(value));
      continue;
    }
    const from = /^FROM\s+(?:--\S+\s+)*(\S+)(?:\s+AS\s+(\S+))?/i.exec(line);
    if (!from) continue;
    froms += 1;
    const raw = from[1];
    const image = substitute(raw, vars);
    if (image === null) failures.push(`FROM ${raw}: uses an ARG with no default, cannot be pinned`);
    else if (stages.has(image.toLowerCase()) || image === 'scratch') {
      // previous stage or empty image: nothing to pin here
    } else if (!PINNED.test(image)) {
      failures.push(`FROM ${image}: not name:version@sha256:<digest>`);
    }
    if (from[2]) stages.add(from[2].toLowerCase());
  }
  if (froms === 0) failures.push('no FROM line found');
  return failures;
}

/**
 * Returns "name (reason)" for every service that is not pinned. A service with `image:` and no
 * `build:` must be name:version@sha256:digest. A service with `build:` is judged by its Dockerfile
 * (context + dockerfile as `docker compose config` resolves them), whatever local `image:` name it has.
 */
function unpinnedServices(services) {
  const bad = [];
  for (const [name, s] of Object.entries(services)) {
    if (s.build) {
      const b = typeof s.build === 'string' ? { context: s.build } : s.build;
      const context = isAbsolute(b.context) ? b.context : resolve(ROOT, b.context);
      const file = resolve(context, b.dockerfile ?? 'Dockerfile');
      if (!existsSync(file)) {
        bad.push(`${name} (Dockerfile ${file} does not exist)`);
        continue;
      }
      for (const f of unpinnedFroms(readFileSync(file, 'utf8'), b.args ?? {})) {
        bad.push(`${name} (${f})`);
      }
    } else if (!PINNED.test(s.image ?? '')) {
      bad.push(`${name} (${s.image ?? 'no image'})`);
    }
  }
  return bad;
}

/** Commands that exit 0 whatever the service state; a health check made only of these proves nothing. */
const TRIVIAL = new Set([
  'true',
  ':',
  'exit',
  'echo',
  'printf',
  'sleep',
  '/bin/true',
  '/usr/bin/true',
]);

/**
 * Returns a reason string if a compose health check `test:` cannot fail (or is disabled), else null.
 * Rejects NONE, an empty test, always-true commands, and failure-masking tails (`|| true`, `; exit 0`).
 */
function weakHealthcheck(hc) {
  if (!hc || hc.disable === true) return 'no health check';
  const t = hc.test;
  if (!t || (Array.isArray(t) && t.length === 0)) return 'empty test';
  const kind = Array.isArray(t) ? t[0] : 'CMD-SHELL';
  if (kind === 'NONE') return 'test is NONE';
  const rest = Array.isArray(t) ? t.slice(1) : [t];
  if (!['CMD', 'CMD-SHELL'].includes(kind) || rest.length === 0) return 'test has no command';
  const trimmed = rest.join(' ').trim();
  if (/(\|\||;)\s*(true|:|exit\s+0)\s*$/.test(trimmed)) return `masks failure: ${trimmed}`;
  const segments = trimmed
    .split(/&&|\|\||;|\|/)
    .map((x) => x.trim())
    .filter(Boolean);
  const real = segments.some((seg) => !TRIVIAL.has(seg.split(/\s+/)[0]));
  return real ? null : `always succeeds: ${trimmed}`;
}

/** Returns "name (reason)" for every service whose health check is missing or cannot fail. */
function weakHealthchecks(services) {
  return Object.entries(services).flatMap(([name, s]) => {
    const why = weakHealthcheck(s.healthcheck);
    return why ? [`${name} (${why})`] : [];
  });
}

/** Every `*.json` file under infra/ (the dashboards live under infra/grafana/ or similar). */
function jsonFilesUnder(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return jsonFilesUnder(p);
    return p.endsWith('.json') ? [p] : [];
  });
}

/** All panels of a Grafana dashboard, including those nested in collapsed rows. */
function panelsOf(dashboard) {
  const top = dashboard.panels ?? [];
  return top.flatMap((p) => [p, ...(p.panels ?? [])]);
}

describe('@INFRA-02a @unit One command starts the infrastructure (static rules)', () => {
  let services;
  before(() => {
    services = loadCompose();
  });

  test('@INFRA-02a the six infrastructure services are defined (positive case, so the rules below are not vacuous)', () => {
    const images = Object.values(services).map((s) => s.image ?? '');
    for (const { label, image } of REQUIRED) {
      assert.ok(
        images.some((i) => image.test(i)),
        `no service runs ${label}; images found: ${images.join(', ')}`,
      );
    }
  });

  test('@INFRA-02a every image is pinned to name:version@sha256:digest (build: services via their Dockerfile FROM lines)', () => {
    const bad = unpinnedServices(services);
    assert.deepEqual(bad, [], `images not pinned to version and digest: ${bad.join(', ')}`);
  });

  test('@INFRA-02a every service has a real health check (not NONE, true, exit 0 or similar)', () => {
    const bad = weakHealthchecks(services);
    assert.deepEqual(bad, [], `services without a working health check: ${bad.join(', ')}`);
  });

  test('@INFRA-02a exactly one service publishes host port 9090 (the Prometheus inside otel-lgtm)', () => {
    const owners = Object.entries(services)
      .filter(([, s]) => (s.ports ?? []).some((p) => String(p.published) === '9090'))
      .map(([name, s]) => `${name} (${s.image})`);
    assert.equal(owners.length, 1, `services publishing 9090: [${owners.join(', ')}]`);
    assert.match(owners[0], /grafana\/otel-lgtm/, 'port 9090 must belong to grafana/otel-lgtm');
  });

  test('@INFRA-02a every published port binds to 127.0.0.1 only', () => {
    const published = Object.entries(services).flatMap(([name, s]) =>
      (s.ports ?? []).map((p) => ({ name, published: p.published, host_ip: p.host_ip })),
    );
    assert.ok(published.length > 0, 'no service publishes any port');
    const bad = published
      .filter((p) => p.host_ip !== '127.0.0.1')
      .map((p) => `${p.name}:${p.published} (host_ip=${p.host_ip ?? 'all interfaces'})`);
    assert.deepEqual(bad, [], `ports not bound to 127.0.0.1: ${bad.join(', ')}`);
  });
});

describe('@INFRA-02a @unit Pinning and health-check rules reject bad fixtures (negative cases)', () => {
  const D = 'sha256:' + 'a'.repeat(64);
  let dir;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'infra-02a-'));
    const put = (n, body) => writeFileSync(join(dir, n), body);
    put('Good', `ARG BASE=alpine:3.23@${D}\nFROM $BASE AS base\nRUN true\nFROM base\n`);
    put('Unpinned', 'FROM alpine:3.23\nRUN true\n');
    put('TagOnlyLatest', `FROM alpine:latest@${D}\n`);
    put('SecondStageUnpinned', `FROM alpine:3.23@${D} AS build\nFROM node:26 AS run\nFROM run\n`);
    put('ArgNoDefault', 'ARG BASE\nFROM ${BASE}\n');
    put('ArgUnpinnedDefault', 'ARG BASE=alpine:3.23\nFROM ${BASE}\n');
  });
  after(() => rmSync(dir, { recursive: true, force: true }));

  const svc = (dockerfile) => ({
    app: { image: 'helpdesk/app:dev', build: { context: dir, dockerfile } },
  });

  test('@INFRA-02a a build: service whose Dockerfile pins every FROM (ARG and stage reuse included) passes', () => {
    assert.deepEqual(unpinnedServices(svc('Good')), []);
  });

  test('@INFRA-02a a compose build arg can supply the pinned base image', () => {
    const s = svc('ArgNoDefault');
    s.app.build.args = { BASE: `alpine:3.23@${D}` };
    assert.deepEqual(unpinnedServices(s), []);
  });

  test('@INFRA-02a FROM alpine:3.23 without a digest is named as a failure', () => {
    const bad = unpinnedServices(svc('Unpinned'));
    assert.equal(bad.length, 1);
    assert.match(bad[0], /^app \(FROM alpine:3\.23: not name:version@sha256/);
  });

  test('@INFRA-02a latest tag, unpinned later stage, ARG without default, ARG with unpinned default all fail', () => {
    for (const f of [
      'TagOnlyLatest',
      'SecondStageUnpinned',
      'ArgNoDefault',
      'ArgUnpinnedDefault',
    ]) {
      assert.ok(unpinnedServices(svc(f)).length > 0, `${f} should fail the pinning rule`);
    }
    assert.match(unpinnedServices(svc('SecondStageUnpinned')).join(), /FROM node:26:/);
  });

  test('@INFRA-02a a build: service with a missing Dockerfile fails; a bare unpinned image: fails', () => {
    assert.match(unpinnedServices(svc('Nope')).join(), /does not exist/);
    assert.deepEqual(unpinnedServices({ x: { image: 'alpine:3.23' } }), ['x (alpine:3.23)']);
    assert.deepEqual(unpinnedServices({ x: {} }), ['x (no image)']);
  });

  test('@INFRA-02a always-true or absent health checks are rejected', () => {
    const weak = [
      undefined,
      { disable: true, test: ['CMD', 'pg_isready'] },
      { test: ['NONE'] },
      { test: [] },
      { test: 'true' },
      { test: 'exit 0' },
      { test: ':' },
      { test: ['CMD', 'true'] },
      { test: ['CMD', '/bin/true'] },
      { test: ['CMD-SHELL', 'true'] },
      { test: ['CMD-SHELL', 'exit 0'] },
      { test: ['CMD-SHELL', 'echo ok'] },
      { test: ['CMD-SHELL', 'true && true'] },
      { test: ['CMD-SHELL', 'pg_isready || true'] },
      { test: ['CMD-SHELL', 'curl -f http://localhost/ ; exit 0'] },
    ];
    for (const hc of weak) {
      assert.notEqual(weakHealthcheck(hc), null, `should be rejected: ${JSON.stringify(hc)}`);
    }
    assert.match(weakHealthchecks({ db: { healthcheck: { test: ['CMD', 'true'] } } })[0], /^db \(/);
  });

  test('@INFRA-02a real probes are accepted', () => {
    const ok = [
      { test: ['CMD', 'pg_isready', '-U', 'postgres'] },
      { test: ['CMD-SHELL', 'wget -qO- http://localhost:8333/ || exit 1'] },
      { test: 'curl -f http://localhost:3000/health' },
      { test: ['CMD-SHELL', 'true && curl -f http://localhost/'] },
    ];
    for (const hc of ok) assert.equal(weakHealthcheck(hc), null, JSON.stringify(hc));
  });
});

describe('@INFRA-02a @unit Object storage is S3-compatible (static rules)', () => {
  test('@INFRA-02a .env.example has the S3_* variables and a 5-minute (300 s) default presign expiry', () => {
    const file = join(ROOT, '.env.example');
    assert.ok(existsSync(file), '.env.example does not exist');
    const vars = Object.fromEntries(
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((l) => /^[A-Z0-9_]+=/.test(l))
        .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
    );
    for (const v of ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY']) {
      assert.ok(v in vars, `${v} missing from .env.example`);
    }
    assert.equal(
      vars.S3_PRESIGN_EXPIRES_SECONDS,
      '300',
      'S3_PRESIGN_EXPIRES_SECONDS default must be 300',
    );
  });
});

describe('@INFRA-02a @unit Build spend is visible', () => {
  test('@INFRA-02a the "Build spend" dashboard queries claude_code_cost_usage_total by model', () => {
    const files = jsonFilesUnder(join(ROOT, 'infra'));
    const dashboards = files
      .map((file) => ({ file, json: JSON.parse(readFileSync(file, 'utf8')) }))
      .filter(({ json }) => json.title === 'Build spend');
    assert.equal(
      dashboards.length,
      1,
      `expected exactly one Grafana dashboard titled "Build spend" under infra/, found ${dashboards.length} (JSON files seen: ${files.length})`,
    );
    const exprs = panelsOf(dashboards[0].json).flatMap((p) =>
      (p.targets ?? []).map((t) => String(t.expr ?? '')),
    );
    const byModel = exprs.filter(
      (e) => e.includes('claude_code_cost_usage') && /by\s*\(([^)]*\b)?model\b/.test(e),
    );
    assert.ok(
      byModel.length > 0,
      `no panel queries claude_code_cost_usage_total grouped by model; expressions: ${exprs.join(' | ')}`,
    );
  });
});
