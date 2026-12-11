// Shared helpers for the INFRA-07 budget-warning tests (docs/stories/INFRA-07.md): finds Grafana alert
// rules in a tree, evaluates them against a Prometheus the way Grafana would, and runs a throwaway
// Prometheus seeded with synthetic build spend. Test code only; it changes no product file.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { makeSandbox } from './rebuild-sandbox.mjs';

/** The exact words the status row must show (criterion 3). */
export const STATUS_WORDS = {
  within: 'Within budget',
  warning: 'Warning: 80% reached',
  stopped: 'Stopped: 100% reached',
};

/** Pinned titles of the two status panels at the top of the "Build spend" dashboard (criterion 3). */
export const STATUS_TITLES = { phase: 'Phase budget status', fable: 'Fable cap status' };

/** The four rules, each found by a title that names the scope (Phase or Fable) and the level (80% or 100%). */
export const RULE_KINDS = [
  { scope: 'phase', pct: 80 },
  { scope: 'phase', pct: 100 },
  { scope: 'fable', pct: 80 },
  { scope: 'fable', pct: 100 },
];

const SKIP_DIRS = new Set(['node_modules', '.git']);

/** Every file under `dir`, skipping node_modules and .git; an unreadable or missing folder gives none. */
export function filesUnder(dir, out = []) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) filesUnder(p, out);
    else out.push(p);
  }
  return out;
}

/**
 * Finds every Grafana alert rule under `<root>/infra` in the JSON provisioning format
 * (`{ apiVersion, groups: [{ name, interval, rules: [...] }] }`). Discovery is by content, not by path,
 * so devops-engineer chooses the file name. JSON is required because the repo has no YAML parser.
 * Returns `{ rules: [{ file, group, interval, rule }], yamlRuleFiles: [path] }`.
 */
export function discoverRules(root) {
  const rules = [];
  const yamlRuleFiles = [];
  for (const file of filesUnder(join(root, 'infra'))) {
    if (file.endsWith('.json')) {
      let parsed;
      try {
        parsed = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        continue;
      }
      for (const g of Array.isArray(parsed?.groups) ? parsed.groups : []) {
        for (const rule of g.rules ?? []) {
          rules.push({ file, group: g.name, interval: g.interval, rule });
        }
      }
    } else if (/\.ya?ml$/.test(file)) {
      const text = readFileSync(file, 'utf8');
      if (/datasourceUid/.test(text) && /\bcondition:/.test(text)) yamlRuleFiles.push(file);
    }
  }
  return { rules, yamlRuleFiles };
}

/** Classifies a rule by title into `{ scope: 'phase' | 'fable', pct: 80 | 100 }` or null. */
export function classify(rule) {
  const title = String(rule.title ?? '');
  const pct = /\b(80|100)\s?%/.exec(title)?.[1];
  const scope = /fable/i.test(title) ? 'fable' : /phase/i.test(title) ? 'phase' : null;
  return pct && scope ? { scope, pct: Number(pct) } : null;
}

/** The rule for one kind, or throws a message that says what is missing and which rules were seen. */
export function ruleFor(found, kind) {
  const hits = found.rules.filter((r) => {
    const c = classify(r.rule);
    return c && c.scope === kind.scope && c.pct === kind.pct;
  });
  if (hits.length !== 1) {
    throw new Error(
      `expected exactly one alert rule for ${kind.scope} at ${kind.pct}%, found ${hits.length}; ` +
        `rules found: ${found.rules.map((r) => JSON.stringify(r.rule.title)).join(', ') || 'none'}` +
        (found.yamlRuleFiles.length
          ? `; YAML rule files are not read, use JSON: ${found.yamlRuleFiles}`
          : ''),
    );
  }
  return hits[0].rule;
}

// --- a small evaluator for the Grafana expression nodes ----------------------------------------------

function tokenize(src) {
  const re = /\s*(\$\w+|\d+(?:\.\d+)?(?:e[+-]?\d+)?|>=|<=|==|!=|[()+\-*/<>])/gy;
  const out = [];
  let m;
  let end = 0;
  while ((m = re.exec(src)) !== null) {
    out.push(m[1]);
    end = re.lastIndex;
  }
  if (src.slice(end).trim() !== '') throw new Error(`unsupported math expression: ${src}`);
  return out;
}

/** Evaluates arithmetic and one comparison over `$A`-style references; returns a number (1 or 0 for comparisons). */
function evalMath(src, refs) {
  const t = tokenize(src);
  let i = 0;
  const primary = () => {
    const tok = t[i++];
    if (tok === '(') {
      const v = compare();
      i += 1; // the closing parenthesis
      return v;
    }
    if (tok === '-') return -primary();
    if (tok.startsWith('$')) {
      const v = refs[tok.slice(1)];
      if (v === undefined) throw new Error(`math expression uses unknown ${tok}`);
      return v;
    }
    return Number(tok);
  };
  const product = () => {
    let v = primary();
    while (t[i] === '*' || t[i] === '/') v = t[i++] === '*' ? v * primary() : v / primary();
    return v;
  };
  const sum = () => {
    let v = product();
    while (t[i] === '+' || t[i] === '-') v = t[i++] === '+' ? v + product() : v - product();
    return v;
  };
  function compare() {
    const left = sum();
    const op = t[i];
    if (!['>', '<', '>=', '<=', '==', '!='].includes(op)) return left;
    i += 1;
    const right = sum();
    const results = {
      '>': left > right,
      '<': left < right,
      '>=': left >= right,
      '<=': left <= right,
      '==': left === right,
      '!=': left !== right,
    };
    return results[op] ? 1 : 0;
  }
  return compare();
}

function passes(evaluator, v) {
  const [a, b] = evaluator.params ?? [];
  const checks = {
    gt: v > a,
    lt: v < a,
    within_range: v > Math.min(a, b) && v < Math.max(a, b),
    outside_range: v < Math.min(a, b) || v > Math.max(a, b),
  };
  if (!(evaluator.type in checks)) throw new Error(`unsupported evaluator "${evaluator.type}"`);
  return checks[evaluator.type];
}

/**
 * Evaluates one Grafana alert rule the way Grafana does, against `queryFn(expr) -> number[]` (one number per
 * series, empty when the query has no data). Supports query, reduce, math, threshold and classic_conditions
 * nodes and throws on anything else, so a new node type shows up as a clear failure.
 * Returns `'firing'`, `'normal'` or `'nodata'`; a no-data result is mapped through the rule's
 * `noDataState` (Alerting means firing, OK means normal, anything else stays `'nodata'`).
 */
export async function evaluateRule(rule, queryFn) {
  const nodes = new Map(rule.data.map((n) => [n.refId, n]));
  const memo = new Map();
  const valueOf = async (refId) => {
    if (memo.has(refId)) return memo.get(refId);
    const node = nodes.get(refId);
    if (!node) throw new Error(`rule "${rule.title}" refers to unknown node ${refId}`);
    const m = node.model ?? {};
    let result;
    if (node.datasourceUid !== '__expr__') {
      if (/\$/.test(String(m.expr)))
        throw new Error(`unresolved variable in rule query: ${m.expr}`);
      result = await queryFn(String(m.expr));
    } else if (m.type === 'reduce') {
      result = await valueOf(m.expression);
    } else if (m.type === 'math') {
      const refs = {};
      for (const ref of String(m.expression).match(/\$\w+/g) ?? []) {
        const vals = await valueOf(ref.slice(1));
        if (vals.length > 1)
          throw new Error(`math node ${refId} gets ${vals.length} series from ${ref}`);
        refs[ref.slice(1)] = vals[0];
      }
      result = Object.values(refs).some((v) => v === undefined)
        ? []
        : [evalMath(m.expression, refs)];
    } else if (m.type === 'threshold') {
      const evaluator = m.conditions[0].evaluator;
      result = (await valueOf(m.expression)).map((v) => (passes(evaluator, v) ? 1 : 0));
    } else if (m.type === 'classic_conditions') {
      const outcomes = [];
      for (const c of m.conditions) {
        const vals = await valueOf(c.query.params[0]);
        outcomes.push(vals.length === 0 ? null : vals.some((v) => passes(c.evaluator, v)));
      }
      result = outcomes.some((o) => o === null) ? [] : [outcomes.every(Boolean) ? 1 : 0];
    } else {
      throw new Error(`unsupported expression node type "${m.type}" in rule "${rule.title}"`);
    }
    memo.set(refId, result);
    return result;
  };
  const final = await valueOf(rule.condition);
  if (final.length === 0) {
    if (rule.noDataState === 'Alerting') return 'firing';
    if (rule.noDataState === 'OK') return 'normal';
    return 'nodata';
  }
  return final.some((v) => v !== 0) ? 'firing' : 'normal';
}

/** Evaluates every rule found under `root`; returns `{ 'phase:80': 'firing', ... }`. */
export async function evaluateAll(root, queryFn) {
  const found = discoverRules(root);
  const out = {};
  for (const kind of RULE_KINDS) {
    out[`${kind.scope}:${kind.pct}`] = await evaluateRule(ruleFor(found, kind), queryFn);
  }
  return out;
}

// --- synthetic spend and a throwaway Prometheus --------------------------------------------------------

const STEP = 60; // seconds between samples
const HISTORY = 3 * 3600; // three hours of samples
/** The phase starts two hours before "now", so one hour of spend lies before the phase window. */
export const PHASE_AGE = 2 * 3600;
/** USD added per minute by each synthetic series. Fable carries its own series with the Fable model name. */
const RUNS = [
  { agent: 'backend-dev', model: 'claude-opus-4-8', rate: 0.3 },
  { agent: 'test-engineer', model: 'claude-sonnet-5-5', rate: 0.12 },
  { agent: 'architect', model: 'claude-fable-1', rate: 0.4 },
];

/** OpenMetrics text of the spend counters: three series, samples every minute, last sample `endsAgo` seconds ago. */
function spendOpenMetrics(nowS, endsAgo) {
  const last = Math.floor((nowS - endsAgo) / STEP) * STEP;
  const first = last - HISTORY;
  const lines = [
    '# TYPE claude_code_cost_usage counter',
    '# HELP claude_code_cost_usage synthetic',
  ];
  for (const r of RUNS) {
    let v = 0;
    for (let t = first; t <= last; t += STEP) {
      v += r.rate;
      lines.push(
        `claude_code_cost_usage_total{agent_name="${r.agent}",model="${r.model}",effort="high"} ${v.toFixed(4)} ${t}`,
      );
    }
  }
  lines.push('# EOF');
  return `${lines.join('\n')}\n`;
}

function docker(args) {
  const r = spawnSync('docker', args, { encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(
      `docker ${args.slice(0, 3).join(' ')} failed: ${(r.stderr || r.stdout).trim().slice(-400)}`,
    );
  }
  return r.stdout.trim();
}

/**
 * Starts a throwaway Prometheus holding the synthetic spend, the last sample `endsAgo` seconds old
 * (use more than 300 for a quiet exporter). Returns `{ query(expr) -> number[], stop() }`; `query` runs an
 * instant query and returns one number per series. Needs Docker; the image comes from INFRA05_PROM_IMAGE.
 */
export async function startPrometheus({ endsAgo }) {
  const image = process.env.INFRA05_PROM_IMAGE ?? 'prom/prometheus:latest';
  const dir = mkdtempSync(join(tmpdir(), 'infra07-prom-'));
  mkdirSync(join(dir, 'data'));
  writeFileSync(join(dir, 'fixture.om'), spendOpenMetrics(Math.floor(Date.now() / 1000), endsAgo));
  writeFileSync(
    join(dir, 'prometheus.yml'),
    // Port 1 refuses connections: the claude-code target is down, as when no Claude Code session is open.
    `global:\n  scrape_interval: 1s\nscrape_configs:\n  - job_name: claude-code\n    static_configs:\n      - targets: ['127.0.0.1:1']\n`,
  );
  docker([
    'run',
    '--rm',
    '--user',
    '0',
    '--entrypoint',
    'promtool',
    '-v',
    `${dir}:/w`,
    image,
    'tsdb',
    'create-blocks-from',
    'openmetrics',
    '/w/fixture.om',
    '/w/data',
  ]);
  const container = docker([
    'run',
    '-d',
    '--user',
    '0',
    '-p',
    '127.0.0.1::9090',
    '-v',
    `${join(dir, 'data')}:/prometheus`,
    '-v',
    `${join(dir, 'prometheus.yml')}:/etc/prometheus/prometheus.yml:ro`,
    image,
    '--config.file=/etc/prometheus/prometheus.yml',
    '--storage.tsdb.path=/prometheus',
    '--storage.tsdb.retention.time=30d',
  ]);
  const port = docker(['port', container, '9090/tcp']).split('\n')[0].split(':').pop();
  const base = `http://127.0.0.1:${port}`;
  const query = async (expr) => {
    const url = new URL('/api/v1/query', base);
    url.searchParams.set('query', expr);
    const body = await (await fetch(url)).json();
    if (body.status !== 'success') throw new Error(`${body.errorType}: ${body.error} in: ${expr}`);
    return body.data.result.map((s) => Number(s.value[1]));
  };
  const stop = () => {
    spawnSync('docker', ['rm', '-f', container]);
    rmSync(dir, { recursive: true, force: true });
  };
  for (let i = 0; i < 60; i += 1) {
    try {
      if (
        (await query(`sum(increase(claude_code_cost_usage_total[${PHASE_AGE}s]))`)).length === 1
      ) {
        return { query, stop };
      }
    } catch {
      /* not ready yet */
    }
    await sleep(500);
  }
  stop();
  throw new Error('throwaway Prometheus did not become ready with the synthetic spend loaded');
}

/** What `.claude/hooks/budget-gate.sh` computes for the phase: spend since the phase start, all models. */
export const gatePhaseSpend = (query) =>
  query(`sum(increase(claude_code_cost_usage_total[${PHASE_AGE}s]))`).then((v) => v[0]);

/** What the gate computes for the Fable cap: Fable-model spend over 120 days. */
export const gateFableSpend = (query) =>
  query('sum(increase(claude_code_cost_usage_total{model=~"claude-fable.*"}[120d]))').then(
    (v) => v[0],
  );

/**
 * Makes a temp copy of the generator and its inputs (never the real files) with the current phase P0 started
 * `PHASE_AGE` seconds ago, the phase budget at `phaseBudget` and the Fable cap at `fableCap`.
 * Returns the INFRA-05 sandbox plus `generate()`, which runs the generator once and throws on failure.
 */
export function makeFixtureSandbox({ phaseBudget, fableCap }) {
  const sb = makeSandbox();
  const startIso = new Date(Math.floor(Date.now() / 1000 - PHASE_AGE) * 1000)
    .toISOString()
    .replace('.000Z', 'Z');
  sb.editJson('docs/phase.json', (p) => {
    p.current_phase = 'P0';
    p.started_at.P0 = startIso;
  });
  sb.editJson('.claude/budget.json', (b) => {
    b.phases.P0.budget_usd = phaseBudget;
    b.fable_cap_usd = fableCap;
  });
  const generate = () => {
    const r = sb.run();
    if (r.status !== 0) throw new Error(`generator failed in the sandbox: ${r.stderr || r.stdout}`);
  };
  return { ...sb, generate, startIso };
}

/** Polls `check()` (may be async) until it returns something truthy or `ms` passes; no fixed sleeps. */
export async function until(check, what, ms = 20_000) {
  const end = Date.now() + ms;
  let last;
  for (;;) {
    try {
      const v = await check();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    if (Date.now() > end) {
      throw new Error(
        `timed out after ${ms} ms waiting for: ${what}${last ? ` (last error: ${last.message})` : ''}`,
      );
    }
    await sleep(200);
  }
}

/**
 * Starts the real `otel-lgtm` service of docker-compose.yml (image, environment and bind mounts exactly as
 * the compose file defines them) in a throwaway compose project, with a random host port for Grafana and
 * no named volume, so it never touches the developer's running stack, its data or its ports. The compose
 * file is read through `docker compose config` with an empty env file and dummy passwords, so no `.env`
 * is read. Returns `{ base, adminPassword, stop() }`: `base` is Grafana's URL, `adminPassword` the throwaway
 * password of the `admin` user (for reading what a signed-out viewer may not). Needs Docker and about 2.5 GB.
 */
export async function startGrafanaFromCompose(root) {
  const dir = mkdtempSync(join(tmpdir(), 'infra07-grafana-'));
  const project = `infra07-${process.pid}-${Date.now()}`;
  const emptyEnv = join(dir, 'empty.env');
  writeFileSync(emptyEnv, '');
  // Every variable the compose file marks as required gets a throwaway value, so no .env is needed.
  const required = [
    ...readFileSync(join(root, 'docker-compose.yml'), 'utf8').matchAll(/\$\{(\w+):?\?/g),
  ];
  const env = {
    ...process.env,
    ...Object.fromEntries(required.map((m) => [m[1], 'throwaway-value'])),
  };
  const base = [
    'compose',
    '--env-file',
    emptyEnv,
    '-p',
    project,
    '-f',
    join(root, 'docker-compose.yml'),
  ];
  const run = (args) => {
    const r = spawnSync('docker', [...base, ...args], { encoding: 'utf8', env, cwd: root });
    if (r.status !== 0) {
      throw new Error(
        `docker compose ${args[0]} failed: ${(r.stderr || r.stdout).trim().slice(-600)}`,
      );
    }
    return r.stdout;
  };
  const cfg = JSON.parse(run(['config', '--format', 'json']));
  const binds = cfg.services['otel-lgtm'].volumes.filter((v) => v.type === 'bind');
  const override = join(dir, 'override.yml');
  writeFileSync(
    override,
    [
      'services:',
      '  otel-lgtm:',
      '    ports: !override',
      "      - '127.0.0.1::3000'",
      '    volumes: !override',
      ...binds.map((v) => `      - '${v.source}:${v.target}${v.read_only ? ':ro' : ''}'`),
      '',
    ].join('\n'),
  );
  base.push('-f', override);
  const stop = () => {
    spawnSync('docker', [...base, 'down', '--remove-orphans'], { env, cwd: root });
    rmSync(dir, { recursive: true, force: true });
  };
  try {
    run(['up', '-d', '--no-deps', 'otel-lgtm']);
    const port = run(['port', 'otel-lgtm', '3000']).trim().split(':').pop();
    const url = `http://127.0.0.1:${port}`;
    await until(
      async () => (await fetch(`${url}/api/health`)).ok,
      'Grafana to answer /api/health',
      150_000,
    );
    return { base: url, adminPassword: env.GRAFANA_ADMIN_PASSWORD, stop };
  } catch (e) {
    stop();
    throw e;
  }
}
