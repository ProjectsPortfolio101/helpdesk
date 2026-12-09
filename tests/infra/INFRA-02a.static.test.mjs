// INFRA-02a static checks of docker-compose.yml and the Grafana "Build spend" dashboard JSON.
// Serves docs/stories/INFRA-02a.md scenarios "One command starts the infrastructure" (image and
// health-check rules) and "Build spend is visible" (@unit). Runs inside `pnpm verify`, so CI checks it.
// Needs: node and the `docker compose` plugin (to resolve the compose file; nothing is started).
// Run: node --test tests/infra/INFRA-02a.static.test.mjs
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { before, describe, test } from 'node:test';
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

  test('@INFRA-02a every image is pinned to name:version@sha256:digest', () => {
    const pinned = /^[a-z0-9][a-z0-9./_-]*:[A-Za-z0-9_][A-Za-z0-9._-]*@sha256:[0-9a-f]{64}$/;
    const bad = Object.entries(services)
      .filter(([, s]) => !pinned.test(s.image ?? '') || /:latest@/.test(s.image))
      .map(([name, s]) => `${name} (${s.image ?? 'no image'})`);
    assert.deepEqual(bad, [], `images not pinned to version and digest: ${bad.join(', ')}`);
  });

  test('@INFRA-02a every service has a health check', () => {
    const bad = Object.entries(services)
      .filter(([, s]) => !s.healthcheck || s.healthcheck.disable === true || !s.healthcheck.test)
      .map(([name]) => name);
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
