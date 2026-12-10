// INFRA-05 integration tests (@integration): run the dashboard's own PromQL against a throwaway
// Prometheus that holds synthetic build telemetry, never the live one. One test per scenario of
// docs/stories/INFRA-05.md ("figures reconcile", "silent exporter") plus runtime checks of the privacy,
// orchestrator-naming and slicing rules.
// How: write an OpenMetrics file of synthetic samples, turn it into TSDB blocks with `promtool`,
// start prom/prometheus on them with a scrape job `claude-code` pointing at a dead port, then query.
// Needs: node 26 and Docker (images prom/prometheus; set INFRA05_PROM_IMAGE to pin one). Not in
// `pnpm verify` (needs Docker, like test:stack); run: pnpm test:infra-prometheus (or the node command).
// Run: node --test tests/infra/INFRA-05.prometheus.test.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  FORBIDDEN_LABELS,
  T,
  allExprs,
  dataPanels,
  exprsOf,
  loadDashboard,
  panelByTitle,
  resolveExpr,
} from './lib/spend-dashboard.mjs';

const IMAGE = process.env.INFRA05_PROM_IMAGE ?? 'prom/prometheus:latest';
const STEP = 60; // seconds between synthetic samples
const WINDOW = 7200; // phase window length in seconds
// Last synthetic sample is 30 minutes old, past Prometheus' 5-minute staleness, so "last reported"
// queries must look back further than a plain instant selector.
const T_END = Math.floor((Date.now() / 1000 - 1800) / STEP) * STEP;
const T_START = T_END - WINDOW;

/** Synthetic people only (@example.com). These labels MUST be aggregated away by the dashboard. */
const IDENTITY = {
  user_email: 'qa-fixture@example.com',
  user_id: 'user-0000-fixture',
  user_account_id: 'account-fixture',
  user_account_uuid: '00000000-0000-4000-8000-000000000000',
  organization_id: 'org-fixture',
};

/** One spend series per run. `agent: ''` is the orchestrator (the label is left out, as Claude Code does). */
const RUNS = [
  { agent: '', model: 'claude-opus-4-8', effort: 'high', session: 's0', src: 'main', rate: 0.0173 },
  {
    agent: 'backend-dev',
    model: 'claude-sonnet-5-5',
    effort: 'medium',
    session: 's1',
    src: 'subagent',
    rate: 0.0091,
  },
  {
    agent: 'backend-dev',
    model: 'claude-opus-4-8',
    effort: 'high',
    session: 's2',
    src: 'subagent',
    rate: 0.0137,
  },
  {
    agent: 'test-engineer',
    model: 'claude-sonnet-5-5',
    effort: 'medium',
    session: 's3',
    src: 'subagent',
    rate: 0.0049,
  },
  {
    agent: 'architect',
    model: 'claude-fable-1',
    effort: 'high',
    session: 's4',
    src: 'subagent',
    rate: 0.0311,
  },
];

const labelText = (labels) =>
  Object.entries(labels)
    .map(([k, v]) => `${k}="${v}"`)
    .join(',');

/** Cumulative counter values for one series over the window (a sample just before the window too). */
function series(name, labels, perStep) {
  const lines = [];
  let value = 0;
  for (let t = T_START - STEP; t <= T_END; t += STEP) {
    const i = (t - T_START) / STEP;
    value += perStep * (1 + (((i % 7) + 7) % 7) / 10);
    lines.push(`${name}_total{${labelText(labels)}} ${value.toFixed(6)} ${t}`);
  }
  return lines;
}

/** Builds the OpenMetrics text for every metric the dashboard reads. */
function buildOpenMetrics() {
  const families = new Map();
  const add = (family, lines) => families.set(family, [...(families.get(family) ?? []), ...lines]);
  for (const r of RUNS) {
    const base = {
      ...(r.agent ? { agent_name: r.agent } : {}),
      model: r.model,
      effort: r.effort,
      query_source: r.src,
      session_id: r.session,
      ...IDENTITY,
    };
    add('claude_code_cost_usage', series('claude_code_cost_usage', base, r.rate));
    for (const [type, share] of [
      ['input', 900],
      ['output', 300],
      ['cacheRead', 5000],
      ['cacheCreation', 700],
    ]) {
      add(
        'claude_code_token_usage',
        series('claude_code_token_usage', { ...base, type }, r.rate * share),
      );
    }
    add('claude_code_active_time', series('claude_code_active_time', { ...base, type: 'cli' }, 11));
    add('claude_code_session_count', series('claude_code_session_count', base, 0.001));
    if (r.agent === 'backend-dev') {
      add('claude_code_commit_count', series('claude_code_commit_count', base, 0.01));
      add('claude_code_pull_request_count', series('claude_code_pull_request_count', base, 0.004));
      add(
        'claude_code_lines_of_code_count',
        series('claude_code_lines_of_code_count', { ...base, type: 'added' }, 5),
      );
    }
  }
  const out = [];
  for (const [family, lines] of families) {
    out.push(`# TYPE ${family} counter`, `# HELP ${family} synthetic fixture`, ...lines);
  }
  out.push('# EOF');
  return out.join('\n') + '\n';
}

function docker(args, opts = {}) {
  const r = spawnSync('docker', args, { encoding: 'utf8', ...opts });
  if (r.status !== 0)
    throw new Error(
      `docker ${args.slice(0, 3).join(' ')} failed: ${(r.stderr || r.stdout).trim().slice(-400)}`,
    );
  return r.stdout.trim();
}

let dir;
let container;
let base;
const dash = loadDashboardOrNull();

/** The dashboard may not exist yet in Mode 1; tests then fail with a clear message, not a crash. */
function loadDashboardOrNull() {
  try {
    return loadDashboard();
  } catch (e) {
    return { error: e.message };
  }
}
const needDashboard = () => {
  assert.ok(!dash.error, dash.error);
  return dash;
};

/** Instant query at `time` (unix seconds; default now). Returns the result vector; throws on error. */
async function query(expr, time) {
  const url = new URL('/api/v1/query', base);
  url.searchParams.set('query', expr);
  if (time !== undefined) url.searchParams.set('time', String(time));
  const res = await fetch(url);
  const body = await res.json();
  if (body.status !== 'success') throw new Error(`${body.errorType}: ${body.error} in: ${expr}`);
  return body.data.result;
}
const total = (vec) => vec.reduce((a, s) => a + Number(s.value[1]), 0);
const gate = (extra = '') => `sum(increase(claude_code_cost_usage_total${extra}[${WINDOW}s]))`;
const firstExpr = (title, vars) =>
  resolveExpr(exprsOf(panelByTitle(needDashboard(), title))[0], dash, WINDOW, vars);
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.005, `${msg}: ${a} vs ${b}`);

before(
  async () => {
    dir = mkdtempSync(join(tmpdir(), 'infra05-prom-'));
    mkdirSync(join(dir, 'data'));
    writeFileSync(join(dir, 'fixture.om'), buildOpenMetrics());
    writeFileSync(
      join(dir, 'prometheus.yml'),
      // Port 1 refuses connections, so the claude-code target is "down", as when no session is open.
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
      IMAGE,
      'tsdb',
      'create-blocks-from',
      'openmetrics',
      '/w/fixture.om',
      '/w/data',
    ]);
    container = docker([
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
      IMAGE,
      '--config.file=/etc/prometheus/prometheus.yml',
      '--storage.tsdb.path=/prometheus',
      '--storage.tsdb.retention.time=30d',
    ]);
    const port = docker(['port', container, '9090/tcp']).split('\n')[0].split(':').pop();
    base = `http://127.0.0.1:${port}`;
    // Ready, fixture loaded, and the dead scrape target has produced its first `up` = 0.
    for (let i = 0; i < 60; i += 1) {
      try {
        const up = await query('up{job="claude-code"}');
        const cost = await query(gate(), T_END);
        if (up.length === 1 && cost.length === 1) return;
      } catch {
        /* not ready yet */
      }
      await sleep(500);
    }
    throw new Error('throwaway Prometheus did not become ready with the fixture loaded');
  },
  { timeout: 120_000 },
);

after(() => {
  if (container) spawnSync('docker', ['rm', '-f', container]);
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe('@INFRA-05 The figures reconcile with the budget gate (@integration)', () => {
  test('@INFRA-05 the fixture itself is sane (non-zero spend, five runs, orchestrator without label)', async () => {
    const g = total(await query(gate(), T_END));
    assert.ok(g > 10, `fixture spend ${g}`);
    assert.equal((await query('count(claude_code_cost_usage_total)', T_END))[0].value[1], '5');
  });

  test('@INFRA-05 phase total, agent breakdown and model breakdown equal the budget gate to the cent', async () => {
    const want = total(await query(gate(), T_END));
    const phase = await query(firstExpr(T.recon.phase), T_END);
    const agents = await query(firstExpr(T.recon.agents), T_END);
    const models = await query(firstExpr(T.recon.models), T_END);
    assert.equal(phase.length, 1, 'phase total must be one number');
    assert.equal(agents.length, 1, 'agent total must be one number');
    assert.equal(models.length, 1, 'model total must be one number');
    near(total(phase), want, 'phase total vs budget gate');
    near(total(agents), want, 'agent breakdown total vs budget gate');
    near(total(models), want, 'model breakdown total vs budget gate');
  });

  test('@INFRA-05 the agent table and the model panel, summed row by row, also equal the gate', async () => {
    const d = needDashboard();
    const want = total(await query(gate(), T_END));
    const byLabel = async (title, label) => {
      const sums = [];
      for (const expr of exprsOf(panelByTitle(d, title))) {
        const vec = await query(resolveExpr(expr, d, WINDOW), T_END);
        if (vec.length > 1 && vec.every((s) => label in s.metric)) sums.push(total(vec));
      }
      return sums;
    };
    const agentSums = await byLabel(T.agents, 'agent_name');
    assert.ok(
      agentSums.some((s) => Math.abs(s - want) < 0.005),
      `no agent-table query sums to ${want}; sums: ${agentSums.join(', ')}`,
    );
    const modelSums = await byLabel(T.spendByModel, 'model');
    assert.ok(
      modelSums.some((s) => Math.abs(s - want) < 0.005),
      `no model query sums to ${want}; sums: ${modelSums.join(', ')}`,
    );
  });

  test('@INFRA-05 slicing works: one agent, one effort, and one model each match the gate with the same filter', async () => {
    for (const [vars, selector] of [
      [{ agent: 'backend-dev' }, '{agent_name="backend-dev"}'],
      [{ effort: 'high' }, '{effort="high"}'],
      [{ model: 'claude-sonnet-5-5' }, '{model="claude-sonnet-5-5"}'],
      [
        { agent: 'backend-dev|test-engineer', model: 'claude-sonnet.*' },
        '{agent_name=~"backend-dev|test-engineer",model=~"claude-sonnet.*"}',
      ],
    ]) {
      const want = total(await query(gate(selector), T_END));
      assert.ok(want > 0, `fixture has no spend for ${JSON.stringify(vars)}`);
      const got = total(await query(firstExpr(T.recon.phase, vars), T_END));
      near(got, want, `phase total sliced by ${JSON.stringify(vars)}`);
    }
  });

  test('@INFRA-05 every query is valid PromQL and returns no personal or account labels', async () => {
    const d = needDashboard();
    const problems = [];
    let ran = 0;
    for (const { title, expr } of allExprs(d)) {
      let resolved;
      try {
        resolved = resolveExpr(expr, d, WINDOW);
      } catch (e) {
        problems.push(`${title}: ${e.message}`);
        continue;
      }
      try {
        const vec = await query(resolved, T_END);
        ran += 1;
        for (const s of vec) {
          const leaked = FORBIDDEN_LABELS.filter((l) => l in (s.metric ?? {}));
          if (leaked.length) problems.push(`${title}: result carries ${leaked.join(', ')}`);
        }
      } catch (e) {
        problems.push(`${title}: ${e.message}`);
      }
    }
    assert.ok(ran >= 30, `only ${ran} dashboard queries ran; the new dashboard is not in place`);
    assert.deepEqual(problems, []);
  });

  test('@INFRA-05 a series with no agent_name comes back as "orchestrator", never blank, in every per-agent query', async () => {
    const d = needDashboard();
    const checked = [];
    for (const p of dataPanels(d)) {
      for (const expr of exprsOf(p)) {
        if (!/by\s*\([^)]*\bagent_name\b/.test(expr)) continue;
        const vec = await query(resolveExpr(expr, d, WINDOW), T_END);
        if (!vec.length) continue;
        checked.push(p.title);
        const names = vec.map((s) => s.metric.agent_name);
        assert.ok(
          names.every((n) => typeof n === 'string' && n !== ''),
          `"${p.title}": a row has a blank or missing agent_name`,
        );
        assert.ok(
          names.includes('orchestrator'),
          `"${p.title}": orchestrator row missing (got ${names})`,
        );
      }
    }
    assert.ok(checked.length >= 3, `only ${checked.length} per-agent queries returned data`);
  });
});

describe('@INFRA-05 A silent exporter is visible (@integration)', () => {
  test('@INFRA-05 with the claude-code target down, the health panel reads "Not reporting" with the last sample time', async () => {
    const d = needDashboard();
    const panel = panelByTitle(d, T.health);
    const up = await query('up{job="claude-code"}');
    assert.equal(up[0].value[1], '0', 'precondition: the claude-code target must be down');
    const mappings = JSON.stringify(panel.fieldConfig?.defaults?.mappings ?? []);
    assert.match(
      mappings,
      /Not reporting/,
      'health panel needs a value mapping to "Not reporting"',
    );
    const state = panel.targets.find((t) => t.refId === 'A');
    const last = panel.targets.find((t) => t.refId === 'B');
    assert.ok(
      state && last,
      'health panel needs target A (state: 1 reporting, 0 not) and B (last sample, unix time)',
    );
    const stateVec = await query(resolveExpr(state.expr, d, WINDOW));
    assert.equal(
      stateVec.length,
      1,
      'state query must return exactly one value even when the target is down',
    );
    assert.equal(
      Number(stateVec[0].value[1]),
      0,
      'state must be 0 (Not reporting) while the target is down',
    );
    assert.match(
      JSON.stringify(panel.fieldConfig),
      /"value":\s*"?0"?[\s\S]*Not reporting|Not reporting[\s\S]*"value":\s*"?0"?|"0"\s*:\s*\{[^}]*Not reporting/,
      'value 0 must be the one mapped to "Not reporting"',
    );
    const lastVec = await query(resolveExpr(last.expr, d, WINDOW));
    assert.equal(
      lastVec.length,
      1,
      'last-sample query must return one value even though the data is older than 5 minutes',
    );
    let seen = Number(lastVec[0].value[1]);
    if (seen > 1e12) seen /= 1000;
    assert.ok(
      Math.abs(seen - T_END) <= STEP,
      `last sample time ${seen} should be the fixture's last sample ${T_END}`,
    );
  });
});
