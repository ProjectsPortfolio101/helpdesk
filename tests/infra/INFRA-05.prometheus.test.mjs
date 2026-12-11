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
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildDashboard } from '../../scripts/spend-dashboard/generate.mjs';
import {
  FILTERED_METRIC,
  FORBIDDEN_LABELS,
  ROOT,
  T,
  allExprs,
  dataPanels,
  exprsOf,
  loadDashboard,
  panelByTitle,
  refIdOfColumn,
  resolveExpr,
} from './lib/spend-dashboard.mjs';

const FABLE_CAP = JSON.parse(
  readFileSync(join(ROOT, '.claude', 'budget.json'), 'utf8'),
).fable_cap_usd;
const IMAGE = process.env.INFRA05_PROM_IMAGE ?? 'prom/prometheus:latest';
const STEP = 60; // seconds between synthetic samples
const WINDOW = 7200; // phase window length in seconds
// Last synthetic sample is 30 minutes old, past Prometheus' 5-minute staleness, so "last reported"
// queries must look back further than a plain instant selector.
const T_END = Math.floor((Date.now() / 1000 - 1800) / STEP) * STEP;
// Three days of history, so the forecast and the phase table can be checked with real elapsed days
// (the forecast shows n/a under two days). The phase window above stays two hours.
const DAY = 86400;
const HISTORY = 3 * DAY;
const T_FIRST = T_END - HISTORY;
/** Agent that carries named pull-request, commit and active-time series: the positive control. */
const CONTROL = 'architect';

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

/** Growth factor of sample number `i`: a repeating 1.0 to 1.6, so no window of data is perfectly linear. */
const factor = (i) => 1 + (i % 7) / 10;
/** Time of sample number `i` (sample 0 is the first sample of every series). */
const sampleTime = (i) => T_FIRST + i * STEP;
/** Index of the last sample (at T_END). */
const LAST = HISTORY / STEP;
/** What a counter growing `perStep` per sample adds between sample `from` (exclusive) and `to`. */
const grown = (perStep, from, to) => {
  let sum = 0;
  for (let i = from + 1; i <= to; i += 1) sum += perStep * factor(i);
  return sum;
};

/** Cumulative counter values for one series over the three days of history. */
function series(name, labels, perStep) {
  const lines = [];
  let value = 0;
  for (let i = 0; i <= LAST; i += 1) {
    value += perStep * factor(i);
    lines.push(`${name}_total{${labelText(labels)}} ${value.toFixed(6)} ${sampleTime(i)}`);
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
    // The live telemetry records active time with no agent_name, model or effort.
    add(
      'claude_code_active_time',
      series('claude_code_active_time', { session_id: r.session, type: 'cli', ...IDENTITY }, 11),
    );
    add('claude_code_session_count', series('claude_code_session_count', base, 0.001));
  }
  // Pull requests and commits are recorded with no agent_name either (one series for the whole build).
  const unnamed = { session_id: 's0', ...IDENTITY };
  add('claude_code_commit_count', series('claude_code_commit_count', unnamed, 0.01));
  add('claude_code_pull_request_count', series('claude_code_pull_request_count', unnamed, 0.004));
  add(
    'claude_code_lines_of_code_count',
    series('claude_code_lines_of_code_count', { ...unnamed, type: 'added' }, 5),
  );
  // Positive control: one agent that does carry its name on all three, so a query that is simply
  // always empty or always NaN cannot pass the per-agent checks.
  const named = { agent_name: CONTROL, session_id: 's4', ...IDENTITY };
  add('claude_code_commit_count', series('claude_code_commit_count', named, 0.007));
  add('claude_code_pull_request_count', series('claude_code_pull_request_count', named, 0.003));
  add('claude_code_active_time', series('claude_code_active_time', { ...named, type: 'cli' }, 13));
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
        // Pure denominators (active time, pull requests) are checked by their own test below.
        if (!FILTERED_METRIC.test(expr)) continue;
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

// ---------------------------------------------------------------------------------------------
// Fix round 1 (code review of INFRA-05): honest ratios, project-wide Fable cap, phase values, forecast.
// ---------------------------------------------------------------------------------------------

/** Maps a result vector to {agent_name -> number}; a series with no agent_name is keyed "". */
const byAgent = (vec) => new Map(vec.map((s) => [s.metric.agent_name ?? '', Number(s.value[1])]));
const scalarOf = (vec, msg) => {
  assert.equal(vec.length, 1, msg);
  return Number(vec[0].value[1]);
};

describe('@INFRA-05 No agent is credited with work the telemetry does not name (@integration)', () => {
  test('@INFRA-05 the fixture records pull requests, commits and active time without agent_name, plus one named control', async () => {
    for (const metric of [
      'claude_code_pull_request_count_total',
      'claude_code_commit_count_total',
    ]) {
      assert.equal(
        (await query(`count(${metric}{agent_name=""})`, T_END))[0].value[1],
        '1',
        metric,
      );
      assert.equal(
        (await query(`count(${metric}{agent_name="${CONTROL}"})`, T_END))[0].value[1],
        '1',
        metric,
      );
    }
    assert.equal(
      (await query('count(claude_code_active_time_total{agent_name=""})', T_END))[0].value[1],
      '5',
    );
    assert.equal(
      (await query(`count(claude_code_active_time_total{agent_name="${CONTROL}"})`, T_END))[0]
        .value[1],
      '1',
    );
  });

  test('@INFRA-05 Active hours and Dollars per pull request show n/a for every agent without a matching agent_name, orchestrator included', async () => {
    const d = needDashboard();
    const panel = panelByTitle(d, T.agents);
    const exprOf = (column) =>
      resolveExpr(
        panel.targets.find((t) => t.refId === refIdOfColumn(panel, column)).expr,
        d,
        WINDOW,
      );
    const dollars = byAgent(await query(exprOf('Dollars'), T_END));
    assert.ok(dollars.has('orchestrator'), 'precondition: the orchestrator has spend');
    const named = (metric) => `sum(increase(${metric}{agent_name="${CONTROL}"}[${WINDOW}s]))`;
    const wantHours = scalarOf(
      await query(`${named('claude_code_active_time_total')} / 3600`, T_END),
    );
    const wantPerPr =
      scalarOf(
        await query(
          `sum(increase(claude_code_cost_usage_total{agent_name="${CONTROL}"}[${WINDOW}s]))`,
          T_END,
        ),
      ) / scalarOf(await query(named('claude_code_pull_request_count_total'), T_END));
    assert.ok(wantHours > 0 && wantPerPr > 0, 'precondition: the control agent has both figures');

    for (const [column, want] of [
      ['Active hours', wantHours],
      ['Dollars per pull request', wantPerPr],
    ]) {
      const rows = byAgent(await query(exprOf(column), T_END));
      // First the wrong numbers (the bug), then the missing n/a cells.
      for (const [agent, value] of rows) {
        if (agent !== CONTROL && !Number.isNaN(value))
          assert.fail(
            `"${column}": ${agent || '(blank agent_name)'} has no named series but shows ${value}`,
          );
      }
      near(rows.get(CONTROL), want, `"${column}" for ${CONTROL} (named series)`);
      for (const agent of dollars.keys()) {
        assert.ok(
          rows.has(agent),
          `"${column}": no row for ${agent}, so its cell would be blank, not n/a`,
        );
      }
    }
  });

  test('@INFRA-05 every agent-grouped query on a denominator (active time, pull requests, commits) leaves out the series with no agent_name', async () => {
    const d = needDashboard();
    const problems = [];
    for (const p of dataPanels(d)) {
      for (const expr of exprsOf(p)) {
        if (FILTERED_METRIC.test(expr)) continue;
        if (!/claude_code_(active_time|pull_request_count|commit_count)_total/.test(expr)) continue;
        if (!/by\s*\([^)]*\bagent_name\b/.test(expr)) continue;
        for (const s of await query(resolveExpr(expr, d, WINDOW), T_END)) {
          const name = s.metric.agent_name ?? '';
          if (name === '' || name === 'orchestrator')
            problems.push(`${p.title}: a "${name}" row has ${s.value[1]}`);
        }
      }
    }
    assert.deepEqual(problems, []);
  });

  for (const [title, metric] of [
    [T.perPr, 'claude_code_pull_request_count_total'],
    [T.perCommit, 'claude_code_commit_count_total'],
  ]) {
    test(`@INFRA-05 "${title}" is total spend over all ${metric === 'claude_code_commit_count_total' ? 'commits' : 'pull requests'} in the range, one number`, async () => {
      const vec = await query(firstExpr(title), T_END);
      assert.ok(
        !('agent_name' in (vec[0]?.metric ?? {})),
        `"${title}" must not carry an agent_name`,
      );
      const got = scalarOf(vec, `"${title}" must return exactly one number`);
      const spend = total(await query(gate(), T_END));
      const units = total(await query(`sum(increase(${metric}[${WINDOW}s]))`, T_END));
      assert.ok(units > 0, 'precondition: the fixture has pull requests and commits in the range');
      near(got, spend / units, `"${title}"`);
    });
  }
});

describe('@INFRA-05 The Fable cap is project-wide (@integration)', () => {
  const others = { agent: 'test-engineer', model: 'claude-sonnet-5-5', effort: 'medium' };
  const FABLE_ALL = 'sum(increase(claude_code_cost_usage_total{model=~"claude-fable.*"}[180d]))';

  test('@INFRA-05 "Fable spend vs cap" shows the same Fable spend whatever agent, model and effort are selected', async () => {
    const d = needDashboard();
    const panel = panelByTitle(d, T.fable);
    const run = async (refId, vars) => {
      const t = panel.targets.find((x) => x.refId === refId);
      return query(resolveExpr(t.expr, d, WINDOW, vars), T_END);
    };
    const all = scalarOf(await run('A'), 'Fable spend must be one number');
    const sliced = scalarOf(await run('A', others), 'sliced Fable spend must be one number');
    const want = total(await query(FABLE_ALL, T_END));
    assert.ok(want > 1, `precondition: the fixture has Fable spend (${want})`);
    near(all, want, 'Fable spend, nothing selected');
    near(sliced, want, 'Fable spend with agent, model and effort selected to others');
    assert.equal(scalarOf(await run('B', others)), FABLE_CAP);
  });

  test('@INFRA-05 "Fable spend vs cap over time" draws the same line whatever agent, model and effort are selected', async () => {
    const d = needDashboard();
    const panel = panelByTitle(d, T.fableOverTime);
    const a = panel.targets.find((x) => x.refId === 'A');
    const all = scalarOf(await query(resolveExpr(a.expr, d, WINDOW), T_END), 'line A, all');
    const sliced = scalarOf(
      await query(resolveExpr(a.expr, d, WINDOW, others), T_END),
      'line A, sliced',
    );
    assert.ok(all > 1, `precondition: the line is above zero (${all})`);
    near(sliced, all, 'Fable running total with other filters selected');
  });
});

describe('@INFRA-05 The phase table equals the budget gate for each phase (@integration)', () => {
  // Two phases with the boundary inside the data. Index choices put the step after the boundary on
  // the fixture's average growth, so a correct implementation matches to the cent while the old
  // difference of two 180-day windows is off by about three cents.
  const E0 = sampleTime(2879); // end of P0 = start of P1 (sample 2879, 1 day 1 minute before the last)
  const S0 = sampleTime(1440); // start of P0
  const phases = [
    { id: 'P0', name: 'Closed', budget: 100, start: S0, end: E0, plannedEnd: E0, startIso: '' },
    {
      id: 'P1',
      name: 'Open',
      budget: 200,
      start: E0,
      end: null,
      plannedEnd: T_END + 10 * DAY,
      startIso: '',
    },
  ];
  const dash = buildDashboard({ phases, fableCap: FABLE_CAP, current: 'P1' });
  const spendExpr = () => {
    const panel = panelByTitle(dash, T.phases);
    return panel.targets.find((t) => t.refId === refIdOfColumn(panel, 'Spend')).expr;
  };
  const rows = async (range) =>
    new Map(
      (await query(resolveExpr(spendExpr(), dash, range), T_END)).map((s) => [
        s.metric.phase,
        Number(s.value[1]),
      ]),
    );
  const increaseOver = async (seconds, at) =>
    total(await query(`sum(increase(claude_code_cost_usage_total[${seconds}s]))`, at));

  test('@INFRA-05 closed and open phase Spend each equal increase(cost[phase window]) at the phase end, to the cent', async () => {
    const openWindow = T_END - E0;
    const got = await rows(openWindow);
    assert.deepEqual(
      [...got.keys()].sort((a, b) => a.localeCompare(b)),
      ['P0', 'P1'],
      'one Spend row per phase',
    );
    const wantClosed = await increaseOver(E0 - S0, E0);
    const wantOpen = await increaseOver(openWindow, T_END);
    assert.ok(
      wantClosed > 20 && wantOpen > 20,
      `precondition: spend in both phases (${wantClosed}, ${wantOpen})`,
    );
    near(got.get('P0'), wantClosed, 'closed phase P0 Spend');
    near(got.get('P1'), wantOpen, 'open phase P1 Spend');
  });

  test('@INFRA-05 a closed phase does not depend on the dashboard time range', async () => {
    const a = (await rows(T_END - E0)).get('P0');
    const b = (await rows(WINDOW)).get('P0');
    near(a, b, 'closed phase P0 Spend with two different time ranges');
  });

  test('@INFRA-05 the phase Spend figures add up to the total over both windows, to the cent', async () => {
    const got = await rows(T_END - E0);
    const wantTotal = await increaseOver(T_END - S0, T_END);
    near(got.get('P0') + got.get('P1'), wantTotal, 'P0 + P1 vs total over both windows');
  });
});

describe('@INFRA-05 The forecast waits for two days of data (@integration)', () => {
  /** A dashboard whose only phase started `elapsed` seconds before the last sample and ends 4 days later. */
  const onePhase = (elapsed) =>
    buildDashboard({
      phases: [
        {
          id: 'P0',
          name: 'Only',
          budget: 5000,
          start: T_END - elapsed,
          end: null,
          plannedEnd: T_END + 4 * DAY,
          startIso: '',
        },
      ],
      fableCap: FABLE_CAP,
      current: 'P0',
    });
  const headline = async (elapsed) => {
    const d = onePhase(elapsed);
    const t = panelByTitle(d, 'Forecast landing spend').targets.find((x) => x.refId === 'A');
    return query(resolveExpr(t.expr, d, elapsed), T_END);
  };
  const tableForecast = async (elapsed) => {
    const d = onePhase(elapsed);
    const panel = panelByTitle(d, T.phases);
    const t = panel.targets.find((x) => x.refId === refIdOfColumn(panel, 'Forecast'));
    return query(resolveExpr(t.expr, d, elapsed), T_END);
  };

  for (const elapsed of [DAY, Math.round(1.9 * DAY)]) {
    test(`@INFRA-05 with ${elapsed / DAY} days of phase data the headline and table forecasts are NaN, shown as n/a`, async () => {
      const head = scalarOf(
        await headline(elapsed),
        'headline forecast must be one value (NaN), not empty',
      );
      assert.ok(
        Number.isNaN(head),
        `headline forecast with ${elapsed / DAY} days is ${head}, want NaN`,
      );
      const table = scalarOf(
        await tableForecast(elapsed),
        'table forecast must be one value (NaN), not empty',
      );
      assert.ok(
        Number.isNaN(table),
        `table forecast with ${elapsed / DAY} days is ${table}, want NaN`,
      );
    });
  }

  test('@INFRA-05 with 2.1 days of phase data the forecast is a number above the spend so far', async () => {
    const elapsed = Math.round(2.1 * DAY);
    const spent = total(
      await query(`sum(increase(claude_code_cost_usage_total[${elapsed}s]))`, T_END),
    );
    const head = scalarOf(await headline(elapsed), 'headline forecast');
    assert.ok(Number.isFinite(head) && head > spent, `headline forecast ${head} vs spent ${spent}`);
    const table = scalarOf(await tableForecast(elapsed), 'table forecast');
    assert.ok(Number.isFinite(table) && table > spent, `table forecast ${table} vs spent ${spent}`);
  });

  test('@INFRA-05 with three days of data from the phase start the forecast is spend so far plus the daily average for the four days left', async () => {
    // The oracle uses the fixture's own arithmetic, not Prometheus: spend S over three days, a daily
    // average of S/3, four days to the planned end. Prometheus extrapolation moves it by well under 0.5%.
    const S = RUNS.reduce((sum, r) => sum + grown(r.rate, 0, LAST), 0);
    const want = S + (S / 3) * 4;
    assert.ok(S > 100, `precondition: three days of spend (${S})`);
    const within = (got, label) =>
      assert.ok(
        Math.abs(got - want) / want < 0.005,
        `${label} forecast ${got} vs expected ${want} (spend ${S}, 4 days left)`,
      );
    within(scalarOf(await headline(HISTORY), 'headline forecast'), 'headline');
    within(scalarOf(await tableForecast(HISTORY), 'table forecast'), 'table');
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
