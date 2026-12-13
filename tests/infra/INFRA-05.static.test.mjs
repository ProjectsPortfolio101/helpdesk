// INFRA-05 unit tests (@unit): read the "Build spend: helpdesk" dashboard JSON and check structure,
// queries, variables, privacy and formatting. One describe per scenario of docs/stories/INFRA-05.md,
// plus the "Checkable rules" and the "kept current" (generator drift check) rule.
// Runs inside `pnpm verify` (script test:infra-static). Needs node only; no Docker.
// Run: node --test tests/infra/INFRA-05.static.test.mjs
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENTS,
  COLUMNS,
  DASHBOARD_PATH,
  FILTERED_METRIC,
  FORBIDDEN_LABELS,
  GENERATOR_PATH,
  MODELS,
  ROOT,
  T,
  allExprs,
  columnNames,
  dataPanels,
  exprsOf,
  columnMappings,
  loadDashboard,
  mappedText,
  panelByTitle,
  panelsOf,
  rawDashboard,
  variableByName,
} from './lib/spend-dashboard.mjs';
import { eventually, makeSandbox } from './lib/rebuild-sandbox.mjs';
import { STATUS_TITLES } from './lib/budget-warnings.mjs';

const ids = {
  headline: '@INFRA-05 Headline figures for the selected phase',
  breakdown: '@INFRA-05 Spend broken down by phase, agent, model and their combinations',
  slice: '@INFRA-05 Every panel can be sliced',
  privacy: '@INFRA-05 No personal or account data on the dashboard',
  orchestrator: '@INFRA-05 The orchestrator is named',
  rules: '@INFRA-05 Checkable rules',
};

const dashboard = () => loadDashboard();
const hasCostOrTokens = (e) => FILTERED_METRIC.test(e);
/** A repo input file as it is right now (the real file, read at test time, never a copy of its numbers). */
const repoJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));
const FABLE_CAP = repoJson('.claude/budget.json').fable_cap_usd;
/** Panels that are project-wide by design: the agent, model and effort variables must not reach them. */
const PROJECT_WIDE = [T.fable, T.fableOverTime];

/** Threshold steps of a panel's field defaults, read from structure only (never from the description). */
const stepsOf = (panel) => panel.fieldConfig?.defaults?.thresholds?.steps ?? [];

/** Grafana 13 has no UK date unit id; the UK format is a custom unit (day/month/year, 24-hour). */
const UK_DATE_UNIT = /^time:DD\/MM\/YYYY( HH:mm)?$/;
/** Any date or time unit that is not UK: the dateTimeAs* family, or a custom time: unit in another order. */
const isDateUnit = (u) => /^dateTimeAs|^time:/.test(u);

/**
 * Every unit a panel sets, from field defaults and overrides only. Descriptions, titles and
 * queries are deliberately not read, so prose cannot satisfy a unit check.
 */
function unitsOf(panel) {
  const units = [];
  const defaultUnit = panel.fieldConfig?.defaults?.unit;
  if (typeof defaultUnit === 'string') units.push(defaultUnit);
  for (const o of panel.fieldConfig?.overrides ?? []) {
    for (const x of o.properties ?? []) {
      if (x.id === 'unit' && typeof x.value === 'string') units.push(x.value);
    }
  }
  return units;
}

describe(`${ids.headline} (@unit)`, () => {
  test('@INFRA-05 all ten headline panels exist and sit above every other panel', () => {
    const d = dashboard();
    const headline = T.headline.map((title) => panelByTitle(d, title));
    const maxHeadlineY = Math.max(...headline.map((p) => p.gridPos.y));
    const minHeadlineY = Math.min(...headline.map((p) => p.gridPos.y));
    // INFRA-07 criterion 3 (Mohsin, 10 Dec 2026): the full-width status row comes first, so it is not "another" panel here.
    const status = Object.values(STATUS_TITLES).map((title) => panelByTitle(d, title));
    const others = dataPanels(d).filter(
      (p) => !T.headline.includes(p.title) && !Object.values(STATUS_TITLES).includes(p.title),
    );
    assert.ok(others.length > 0, 'the dashboard has panels besides the headline strip');
    const minOtherY = Math.min(...others.map((p) => p.gridPos.y));
    assert.ok(
      maxHeadlineY <= minOtherY,
      `headline panels must form the top strip (lowest other panel starts at y=${minOtherY}, a headline panel at y=${maxHeadlineY})`,
    );
    // INFRA-07 criterion 3 (Mohsin, 10 Dec 2026): the headline sits directly below the status row, with nothing else above it.
    const statusBottom = Math.max(...status.map((p) => p.gridPos.y + p.gridPos.h));
    const aboveHeadline = dataPanels(d).filter((p) => p.gridPos.y < minHeadlineY);
    assert.deepEqual(
      aboveHeadline.map((p) => p.title).sort((a, b) => a.localeCompare(b)),
      status.map((p) => p.title).sort((a, b) => a.localeCompare(b)),
      'only the two status panels may sit above the headline strip',
    );
    assert.ok(
      minHeadlineY >= statusBottom,
      `the status row must end before the headline starts (status ends at y=${statusBottom}, headline starts at y=${minHeadlineY})`,
    );
  });

  test('@INFRA-05 each headline panel has a query, and the money ones use the cost counter', () => {
    const d = dashboard();
    for (const title of T.headline) {
      const p = panelByTitle(d, title);
      assert.ok(exprsOf(p).some(Boolean), `"${title}" has no query`);
    }
    for (const title of [
      'Phase spend vs budget',
      'Spend today',
      'Spend last 7 days',
      'Total project spend',
      'Fable spend vs cap',
    ]) {
      const joined = exprsOf(panelByTitle(d, title)).join(' ');
      assert.match(
        joined,
        /claude_code_cost_usage_total/,
        `"${title}" must read claude_code_cost_usage_total`,
      );
    }
    assert.match(
      exprsOf(panelByTitle(d, 'Dollars per active hour')).join(' '),
      /claude_code_active_time_total/,
      'burn rate must divide by claude_code_active_time_total',
    );
  });

  test('@INFRA-05 the percentage panel turns amber at 80 and red at 100, in the same colours everywhere', () => {
    const d = dashboard();
    const colourAt = new Map();
    for (const p of dataPanels(d)) {
      const sets = [
        p.fieldConfig?.defaults,
        ...(p.fieldConfig?.overrides ?? []).flatMap((o) =>
          (o.properties ?? [])
            .filter((x) => x.id === 'thresholds')
            .map((x) => ({ thresholds: x.value })),
        ),
      ];
      for (const s of sets) {
        for (const step of s?.thresholds?.steps ?? []) {
          if (step.value === 80 || step.value === 100) {
            const set = colourAt.get(step.value) ?? new Set();
            set.add(step.color);
            colourAt.set(step.value, set);
          }
        }
      }
    }
    assert.ok(
      colourAt.has(80) && colourAt.has(100),
      'no panel defines thresholds at 80 and 100 (percent of budget)',
    );
    assert.equal(
      colourAt.get(80).size,
      1,
      `threshold 80 uses several colours: ${[...colourAt.get(80)].join(', ')}`,
    );
    assert.equal(
      colourAt.get(100).size,
      1,
      `threshold 100 uses several colours: ${[...colourAt.get(100)].join(', ')}`,
    );
    assert.match([...colourAt.get(80)][0], /orange|amber|yellow/i, 'the 80% colour must be amber');
    assert.match([...colourAt.get(100)][0], /red/i, 'the 100% colour must be red');
    const used = JSON.stringify(panelByTitle(d, 'Budget used (%)').fieldConfig);
    assert.match(used, /"value":\s*80/);
    assert.match(used, /"value":\s*100/);
  });

  test('@INFRA-05 the Fable panel draws the cap as a query target and turns amber at 80% and red at the cap', () => {
    const fable = panelByTitle(dashboard(), T.fable);
    const exprs = exprsOf(fable).map((e) => e.trim());
    assert.ok(
      exprs.some((e) => /claude_code_cost_usage_total\{[^}]*model=~"claude-fable/.test(e)),
      'a Fable target must read the cost counter for the Fable model',
    );
    assert.ok(
      exprs.includes(`vector(${FABLE_CAP})`),
      `a target must be exactly vector(${FABLE_CAP}), the cap from .claude/budget.json; have: ${exprs.join(' | ')}`,
    );
    const steps = stepsOf(fable);
    const colourAtStep = (value) => steps.find((st) => st.value === value)?.color;
    assert.match(
      String(colourAtStep(FABLE_CAP)),
      /red/i,
      `threshold step at ${FABLE_CAP} must be red`,
    );
    assert.match(
      String(colourAtStep(FABLE_CAP * 0.8)),
      /orange|amber|yellow/i,
      `threshold step at ${FABLE_CAP * 0.8} must be amber`,
    );
  });

  test('@INFRA-05 the date panel gives a UK date', () => {
    assert.ok(
      unitsOf(panelByTitle(dashboard(), 'Budget runs out on')).some((u) => UK_DATE_UNIT.test(u)),
      'the date must use the custom UK unit time:DD/MM/YYYY (HH:mm)',
    );
  });

  test('@INFRA-05 the forecast shows n/a (not a number) through a nan value mapping', () => {
    const mappings = panelByTitle(dashboard(), 'Forecast landing spend').fieldConfig?.defaults
      ?.mappings;
    assert.equal(
      mappedText(mappings, Number.NaN),
      'n/a',
      'Forecast landing spend needs a special nan mapping to "n/a" in fieldConfig.defaults.mappings',
    );
    assert.equal(
      mappedText(mappings, 1234.5),
      undefined,
      'a real number must not be mapped to text',
    );
  });
});

describe(`${ids.breakdown} (@unit)`, () => {
  for (const title of [T.phases, T.agents, T.sessions]) {
    test(`@INFRA-05 table "${title}" has the required columns`, () => {
      const p = panelByTitle(dashboard(), title);
      assert.equal(p.type, 'table', `"${title}" must be a table panel`);
      const have = columnNames(p);
      const missing = COLUMNS[title].filter((c) => !have.has(c.toLowerCase()));
      assert.deepEqual(
        missing,
        [],
        `columns missing from "${title}" (have: ${[...have].join(', ')})`,
      );
    });
  }

  test('@INFRA-05 the phase table covers P0 to P6 with budgets and start dates generated from the repo files', () => {
    const budget = JSON.parse(readFileSync(join(ROOT, '.claude', 'budget.json'), 'utf8'));
    const phase = JSON.parse(readFileSync(join(ROOT, 'docs', 'phase.json'), 'utf8'));
    const phaseTable = panelByTitle(dashboard(), T.phases);
    // Queries only: the description and title must not be able to satisfy these checks.
    const exprs = exprsOf(phaseTable);
    for (const [id, cfg] of Object.entries(budget.phases)) {
      assert.ok(
        exprs.some((e) =>
          e.includes(`label_replace(vector(${cfg.budget_usd}), "phase", "${id}", "", "")`),
        ),
        `phase table queries lack ${id} with budget ${cfg.budget_usd}`,
      );
    }
    for (const [id, iso] of Object.entries(phase.started_at)) {
      if (iso === null) continue;
      const epoch = Date.parse(iso) / 1000;
      assert.ok(
        exprs.some(
          (e) =>
            e.includes(`vector(${epoch * 1000}), "phase", "${id}"`) ||
            e.includes(`vector(${epoch}), "phase", "${id}"`),
        ),
        `phase table queries do not carry ${id} start ${iso} (epoch ms or s) as a vector`,
      );
    }
    assert.ok(
      unitsOf(phaseTable).some((u) => UK_DATE_UNIT.test(u)),
      'phase dates must use the custom UK unit time:DD/MM/YYYY (HH:mm)',
    );
  });

  test('@INFRA-05 the phase verdict maps used-% to on track below 80, watch from 80 and over from 100', () => {
    const phaseTable = panelByTitle(dashboard(), T.phases);
    const mappings = columnMappings(phaseTable, 'Verdict');
    // Boundary values on both sides of each limit, through the mapping itself.
    const expected = [
      [0, 'on track'],
      [79.9, 'on track'],
      [80, 'watch'],
      [99.9, 'watch'],
      [100, 'over'],
      [250, 'over'],
    ];
    for (const [value, word] of expected) {
      assert.equal(
        mappedText(mappings, value),
        word,
        `Verdict ${value}% must read "${word}" (fieldConfig overrides mappings or defaults.mappings)`,
      );
    }
  });

  test('@INFRA-05 the agent table reads cost, tokens, sessions, active time and pull requests', () => {
    const joined = exprsOf(panelByTitle(dashboard(), T.agents)).join('\n');
    for (const m of [
      'claude_code_cost_usage_total',
      'claude_code_token_usage_total',
      'session_id',
      'claude_code_active_time_total',
      'claude_code_pull_request_count_total',
    ]) {
      assert.ok(joined.includes(m), `agent table queries never use ${m}`);
    }
    assert.match(joined, /quantile|median/i, 'agent table needs a median per run');
    assert.match(joined, /cacheRead/, 'agent table needs the cache-read share');
  });

  test('@INFRA-05 model panels exist and Fable is drawn against its cap over time', () => {
    const d = dashboard();
    assert.match(exprsOf(panelByTitle(d, T.spendByModel)).join(' '), /by\s*\([^)]*\bmodel\b/);
    assert.match(exprsOf(panelByTitle(d, T.tokensByModel)).join(' '), /by\s*\([^)]*\bmodel\b/);
    const over = panelByTitle(d, T.fableOverTime);
    assert.equal(over.type, 'timeseries');
    assert.ok(
      exprsOf(over).some((e) => e.trim() === `vector(${FABLE_CAP})`),
      `the cap line must be a target vector(${FABLE_CAP}); a number in the description does not count`,
    );
  });

  for (const [title, labels] of Object.entries(T.matrices)) {
    test(`@INFRA-05 matrix "${title}" sums cost grouped by ${labels.join(' and ')}`, () => {
      const p = panelByTitle(dashboard(), title);
      const joined = exprsOf(p).join('\n');
      assert.match(joined, /claude_code_cost_usage_total/, `"${title}" must use the cost counter`);
      for (const l of labels) assert.ok(joined.includes(l), `"${title}" must group by ${l}`);
      if (title === 'Agent by day')
        assert.match(joined, /\b1d\b|24h/, 'agent by day needs a daily bucket');
    });
  }

  test('@INFRA-05 the session explorer lists the 20 most expensive sessions', () => {
    const p = panelByTitle(dashboard(), T.sessions);
    const queries = exprsOf(p).join('\n');
    assert.match(queries, /topk\(\s*20/, 'no topk(20, ...) query found');
    assert.match(queries, /session_id/);
  });

  test('@INFRA-05 daily spend is stacked by agent and the efficiency panels exist', () => {
    const d = dashboard();
    const daily = panelByTitle(d, T.dailyByAgent);
    assert.equal(daily.type, 'timeseries');
    assert.equal(
      daily.fieldConfig?.defaults?.custom?.stacking?.mode,
      'normal',
      'daily spend must be stacked',
    );
    for (const title of T.efficiency) panelByTitle(d, title);
  });

  test('@INFRA-05 dollars per pull request and per commit are project-level, with no per-agent panel left', () => {
    const d = dashboard();
    for (const title of T.removedEfficiency) {
      assert.equal(
        panelsOf(d).filter((p) => p.title === title).length,
        0,
        `"${title}" must be gone: the telemetry has no agent on pull requests or commits`,
      );
    }
    for (const [title, metric] of [
      [T.perPr, 'claude_code_pull_request_count_total'],
      [T.perCommit, 'claude_code_commit_count_total'],
    ]) {
      const exprs = exprsOf(panelByTitle(d, title));
      const joined = exprs.join(' ');
      assert.match(joined, /claude_code_cost_usage_total/, `"${title}" needs total spend`);
      assert.ok(joined.includes(metric), `"${title}" needs ${metric}`);
      assert.ok(
        !/by\s*\([^)]*\bagent_name\b/.test(joined),
        `"${title}" must not group by agent_name`,
      );
      assert.ok(!/label_replace/.test(joined), `"${title}" must not rename agents`);
    }
  });
});

describe(`${ids.slice} (@unit)`, () => {
  test('@INFRA-05 variables phase, agent, model, effort and compare exist', () => {
    const d = dashboard();
    for (const name of ['phase', 'agent', 'model', 'effort', 'compare']) {
      assert.ok(variableByName(d, name), `variable "${name}" is missing`);
    }
    const phase = JSON.stringify(variableByName(d, 'phase'));
    for (const id of Object.keys(repoJson('.claude/budget.json').phases))
      assert.ok(phase.includes(id), `phase variable lacks ${id}`);
    assert.match(phase, /All|includeAll":\s*true/);
  });

  for (const name of ['agent', 'model', 'effort']) {
    test(`@INFRA-05 variable "${name}" is multi-select with All = ".*"`, () => {
      const v = variableByName(dashboard(), name);
      assert.ok(v, `variable "${name}" is missing`);
      assert.equal(v.multi, true);
      assert.equal(v.includeAll, true);
      assert.equal(
        v.allValue,
        '.*',
        'allValue must be ".*" so All also matches an empty agent_name',
      );
    });
  }

  test('@INFRA-05 every query on cost or token counters filters by agent, model and effort', () => {
    const d = dashboard();
    // The Fable cap panels are project-wide by design and are checked by their own test below.
    // INFRA-07 criterion 3 (Mohsin, 10 Dec 2026): the two status panels show budget-wide totals, the figure budget-gate.sh reads; exempt by exact title, no other panel.
    const BUDGET_WIDE_STATUS = Object.values(STATUS_TITLES);
    const queries = allExprs(d).filter(
      ({ title, expr }) =>
        hasCostOrTokens(expr) &&
        !PROJECT_WIDE.includes(title) &&
        !BUDGET_WIDE_STATUS.includes(title),
    );
    assert.ok(queries.length >= 10, `expected many cost/token queries, found ${queries.length}`);
    const filters = [
      ['agent_name', 'agent'],
      ['model', 'model'],
      ['effort', 'effort'],
    ];
    const bad = [];
    for (const { title, expr } of queries) {
      // Every selector of the two counters must carry all three matchers.
      const selectors = [...expr.matchAll(/claude_code_(?:cost|token)_usage_total(\{[^}]*\})?/g)];
      for (const s of selectors) {
        for (const [label, variable] of filters) {
          const re = new RegExp(`\\b${label}\\s*=~\\s*"\\$\\{?${variable}(:\\w+)?\\}?"`);
          if (!s[1] || !re.test(s[1]))
            bad.push(`${title}: selector lacks ${label}=~"$${variable}" in ${expr.slice(0, 120)}`);
        }
      }
    }
    assert.deepEqual(bad, []);
  });
});

describe(`${ids.slice} (@unit): project-wide panels`, () => {
  for (const title of PROJECT_WIDE) {
    test(`@INFRA-05 "${title}" ignores the agent, model and effort variables`, () => {
      const exprs = exprsOf(panelByTitle(dashboard(), title));
      assert.ok(
        exprs.some((e) => FILTERED_METRIC.test(e)),
        `"${title}" must read the cost counter`,
      );
      for (const e of exprs) {
        for (const variable of ['agent', 'model', 'effort']) {
          assert.ok(
            !new RegExp(`\\$\\{?${variable}\\b`).test(e),
            `"${title}" must not use $${variable}: ${e.slice(0, 120)}`,
          );
        }
      }
      assert.ok(
        exprs.some((e) => /model=~"claude-fable/.test(e)),
        `"${title}" must still select the Fable model with a fixed matcher`,
      );
    });
  }
});

describe(`${ids.privacy} (@unit @security)`, () => {
  for (const label of FORBIDDEN_LABELS) {
    test(`@INFRA-05 the dashboard JSON never names ${label}`, () => {
      assert.ok(
        !rawDashboard().toLowerCase().includes(label),
        `${label} appears in ${DASHBOARD_PATH}`,
      );
    });
  }

  test('@INFRA-05 the privacy scan is not vacuous: the new dashboard is in place and rich enough to scan', () => {
    const d = dashboard();
    assert.ok(
      dataPanels(d).length >= 30,
      `only ${dataPanels(d).length} panels; the new dashboard is not in place`,
    );
    assert.ok(allExprs(d).filter(({ expr }) => hasCostOrTokens(expr)).length >= 10);
  });

  test('@INFRA-05 no query uses `without` or an unrestricted label dump that could reveal identity labels', () => {
    const offenders = allExprs(dashboard()).filter(
      ({ expr }) =>
        /\bwithout\s*\(|__name__|label_names|\blabel_values\(\s*[a-z_]+\s*\)/.test(expr) &&
        FILTERED_METRIC.test(expr),
    );
    assert.deepEqual(
      offenders,
      [],
      'queries on cost/tokens must use `sum by (...)` with named labels only',
    );
  });

  test('@INFRA-05 every cost or token query aggregates with sum/topk/count by named labels', () => {
    const bad = allExprs(dashboard())
      .filter(({ expr }) => hasCostOrTokens(expr))
      .filter(({ expr }) => !/\b(sum|topk|count|max|avg|quantile|bottomk)\b/.test(expr));
    assert.deepEqual(bad, [], 'raw series would carry the identity labels; aggregate them away');
  });
});

describe(`${ids.orchestrator} (@unit)`, () => {
  test('@INFRA-05 every spend query grouped by agent_name maps the empty label to "orchestrator"', () => {
    const grouped = allExprs(dashboard()).filter(({ expr }) =>
      /by\s*\([^)]*\bagent_name\b/.test(expr),
    );
    assert.ok(grouped.length >= 5, `expected several per-agent queries, found ${grouped.length}`);
    // Queries that never touch the cost or token counters (active time, pull requests, commits) are
    // denominators: the telemetry records them with no agent_name, so renaming that empty label to
    // "orchestrator" would credit the orchestrator with everyone's work (code review, fix round 1).
    const spend = grouped.filter(({ expr }) => hasCostOrTokens(expr));
    const denominators = grouped.filter(({ expr }) => !hasCostOrTokens(expr));
    assert.ok(spend.length >= 5, `expected several per-agent spend queries, found ${spend.length}`);
    const bad = spend.filter(
      ({ expr }) =>
        !/label_replace\([\s\S]*"agent_name"\s*,\s*"orchestrator"\s*,\s*"agent_name"\s*,\s*"\^\$"/.test(
          expr,
        ),
    );
    assert.deepEqual(
      bad.map((b) => `${b.title}: ${b.expr.slice(0, 100)}`),
      [],
      'wrap with label_replace(<vector>, "agent_name", "orchestrator", "agent_name", "^$")',
    );
    const renamed = denominators.filter(({ expr }) => /"orchestrator"/.test(expr));
    assert.deepEqual(
      renamed.map((b) => `${b.title}: ${b.expr.slice(0, 100)}`),
      [],
      'a denominator-only query (active time, pull requests, commits) must not rename the empty agent_name to "orchestrator"',
    );
  });

  test('@INFRA-05 the agent colour list includes the orchestrator', () => {
    const colours = agentColours(dashboard());
    assert.ok(colours.size > 0);
    for (const m of colours.values())
      assert.ok([...m.keys()].some((k) => k.includes('orchestrator')));
  });
});

/** Maps panel title to {matcher text lower-cased -> fixedColor} for panels grouped by `label`. */
function colourOverrides(d, label, types = ['timeseries', 'barchart', 'bargauge', 'piechart']) {
  const out = new Map();
  for (const p of dataPanels(d)) {
    if (!types.includes(p.type)) continue;
    if (!exprsOf(p).some((e) => new RegExp(`by\\s*\\([^)]*\\b${label}\\b`).test(e))) continue;
    const m = new Map();
    for (const o of p.fieldConfig?.overrides ?? []) {
      const c = (o.properties ?? []).find((x) => x.id === 'color' && x.value?.mode === 'fixed');
      if (c) m.set(String(o.matcher?.options ?? '').toLowerCase(), c.value.fixedColor);
    }
    out.set(p.title, m);
  }
  return out;
}
const agentColours = (d) => colourOverrides(d, 'agent_name');

describe(`${ids.rules} (@unit)`, () => {
  test('@INFRA-05 the dashboard is provisioned from the repo and read-only', () => {
    const d = dashboard();
    assert.equal(d.editable, false, 'dashboard.editable must be false');
    assert.equal(d.uid, 'helpdesk-build-spend');
    assert.match(d.title, /^Build spend/);
    const yaml = readFileSync(join(ROOT, 'infra', 'otel-lgtm', 'dashboards.yaml'), 'utf8');
    assert.match(yaml, /allowUiUpdates:\s*false/);
    const compose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
    assert.match(compose, /\.\/infra\/grafana\/dashboards:\/otel-lgtm\/helpdesk-dashboards:ro/);
    assert.match(yaml, /path:\s*\/otel-lgtm\/helpdesk-dashboards/);
  });

  test('@INFRA-05 fixed colours per model, the same on every model panel', () => {
    const per = colourOverrides(dashboard(), 'model');
    assert.ok(per.size >= 3, `expected several model-grouped chart panels, found ${per.size}`);
    const seen = new Map();
    for (const [title, m] of per) {
      for (const model of MODELS) {
        const key = [...m.keys()].find((k) => k.includes(model.toLowerCase()));
        assert.ok(key, `"${title}" has no fixed colour for ${model}`);
        const prev = seen.get(model);
        if (prev)
          assert.equal(m.get(key), prev, `${model} colour differs between panels (at "${title}")`);
        else seen.set(model, m.get(key));
      }
    }
    assert.equal(new Set(seen.values()).size, MODELS.length, 'each model needs its own hue');
  });

  test('@INFRA-05 fixed colours per agent, the same on every agent panel', () => {
    const per = agentColours(dashboard());
    assert.ok(per.size >= 3, `expected several agent-grouped chart panels, found ${per.size}`);
    const seen = new Map();
    for (const [title, m] of per) {
      for (const agent of AGENTS) {
        const key = [...m.keys()].find((k) => k.includes(agent));
        assert.ok(key, `"${title}" has no fixed colour for ${agent}`);
        const prev = seen.get(agent);
        if (prev)
          assert.equal(m.get(key), prev, `${agent} colour differs between panels (at "${title}")`);
        else seen.set(agent, m.get(key));
      }
    }
  });

  test('@INFRA-05 dollars show 2 decimals, tokens are in millions, dates are UK', () => {
    const d = dashboard();
    const wrongDateUnits = dataPanels(d).flatMap((p) =>
      unitsOf(p)
        .filter((u) => isDateUnit(u) && !UK_DATE_UNIT.test(u))
        .map((u) => `${p.title}: ${u}`),
    );
    assert.deepEqual(
      wrongDateUnits,
      [],
      'date units must be the UK custom unit, not US, ISO or a built-in id',
    );
    for (const p of dataPanels(d)) {
      const exprs = exprsOf(p).filter(Boolean);
      const money = exprs.some((e) => /claude_code_cost_usage_total/.test(e));
      if (money) {
        const json = JSON.stringify(p.fieldConfig ?? {});
        assert.match(json, /currencyUSD/, `"${p.title}" shows money without the currencyUSD unit`);
      }
      const defaults = p.fieldConfig?.defaults ?? {};
      if (defaults.unit === 'currencyUSD') {
        assert.equal(defaults.decimals, 2, `"${p.title}" must show dollars to 2 decimals`);
      }
      for (const o of p.fieldConfig?.overrides ?? []) {
        const props = o.properties ?? [];
        if (props.some((x) => x.id === 'unit' && x.value === 'currencyUSD')) {
          assert.ok(
            props.some((x) => x.id === 'decimals' && x.value === 2),
            `"${p.title}" override: dollars need decimals 2`,
          );
        }
      }
      if (p.title === T.tokensByModel) {
        assert.ok(
          exprs.some((e) => /\/\s*(1e6|1000000)\b/.test(e)),
          `"${p.title}" must divide tokens by 1e6`,
        );
      }
    }
    assert.ok(
      unitsOf(panelByTitle(d, T.sessions)).some((u) => UK_DATE_UNIT.test(u)),
      'session start must use the custom UK unit time:DD/MM/YYYY (HH:mm)',
    );
  });

  test('@INFRA-05 every panel has a plain-English description of what good looks like', () => {
    const d = dashboard();
    const bad = [];
    for (const p of dataPanels(d)) {
      const desc = String(p.description ?? '');
      if (desc.length < 40 || !/\bgood\b/i.test(desc))
        bad.push(`${p.title}: "${desc.slice(0, 50)}"`);
    }
    assert.deepEqual(bad, [], 'description must be 40+ characters and say what "good" looks like');
    for (const title of T.efficiency) {
      assert.match(
        panelByTitle(d, title).description,
        /\b(bad|poor|worse|falling|means)\b/i,
        `"${title}" must say what a bad reading means`,
      );
    }
  });

  test('@INFRA-05 every panel uses the Prometheus data source and the page has the reconciliation and health rows', () => {
    const d = dashboard();
    for (const t of [T.recon.phase, T.recon.agents, T.recon.models, T.health]) panelByTitle(d, t);
    assert.ok(panelsOf(d).length > 30, 'the page should be a full dashboard, not a stub');
    for (const p of dataPanels(d)) {
      for (const t of p.targets ?? []) {
        const ds = t.datasource?.type ?? p.datasource?.type;
        assert.equal(ds, 'prometheus', `"${p.title}" target is not Prometheus`);
      }
    }
  });

  test('@INFRA-05 the dashboard is generated from docs/phase.json and .claude/budget.json and a drift check fails when it differs', () => {
    assert.ok(existsSync(GENERATOR_PATH), `generator missing: ${GENERATOR_PATH}`);
    const ok = spawnSync('node', [GENERATOR_PATH, '--check'], { cwd: ROOT, encoding: 'utf8' });
    assert.equal(
      ok.status,
      0,
      `--check must pass on the committed dashboard: ${ok.stderr || ok.stdout}`,
    );
    const dir = mkdtempSync(join(tmpdir(), 'infra05-'));
    const copy = join(dir, 'build-spend.json');
    copyFileSync(DASHBOARD_PATH, copy);
    const tampered = JSON.parse(readFileSync(copy, 'utf8'));
    tampered.title = `${tampered.title} (edited by hand)`;
    writeFileSync(copy, JSON.stringify(tampered, null, 2));
    const bad = spawnSync('node', [GENERATOR_PATH, '--check', '--file', copy], {
      cwd: ROOT,
      encoding: 'utf8',
    });
    assert.notEqual(bad.status, 0, '--check --file <tampered copy> must exit non-zero');
  });
});

// ---------------------------------------------------------------------------------------------
// "Kept current": the dashboard is a build artefact that rebuilds itself when docs/phase.json,
// .claude/budget.json or the BUILD-PLAN.md weeks table change (story Definitions, orchestrator decision
// of 10 Dec 2026). Every test works on a throwaway copy of the generator and its inputs, never the repo.
// ---------------------------------------------------------------------------------------------

const REBUILD = '@INFRA-05 Kept current: the dashboard rebuilds itself';
const WEEK_MS = 7 * 86400 * 1000;

/** Runs `body(sandbox)` and always removes the sandbox, even when an assertion throws. */
async function inSandbox(body) {
  const sb = makeSandbox();
  try {
    await body(sb);
  } finally {
    sb.cleanup();
  }
}

/** Gives one phase `count` planned weeks in the sandbox copy of BUILD-PLAN.md, keeping its first week. */
function setWeeks(sb, id, count) {
  const row = new RegExp(`^(\\|\\s*${id}\\b[^|]*\\|)\\s*(\\d+)\\s+to\\s+\\d+\\s*\\|`, 'm');
  const text = sb.readText('BUILD-PLAN.md');
  const m = text.match(row);
  assert.ok(m, `BUILD-PLAN.md has no weeks row for ${id}`);
  const from = Number(m[2]);
  sb.writeText('BUILD-PLAN.md', text.replace(row, `$1 ${from} to ${from + count - 1} |`));
}

/** One Phases-table query by ref id (A start, B planned or actual end, C budget), as PromQL text. */
const phaseTableExpr = (d, refId) =>
  (panelByTitle(d, T.phases).targets.find((t) => t.refId === refId) ?? {}).expr ?? '';
/** The text the generator emits for one per-phase constant. */
const phaseConst = (n, id) => `label_replace(vector(${n}), "phase", "${id}", "", "")`;
/** The Fable cap the dashboard currently uses, read from the cap panel's `vector(<cap>)` target. */
const fableExprs = (d, title = T.fable) => exprsOf(panelByTitle(d, title));

/** Planned weeks of one phase as the generator reads them: the "<from> to <to>" cell, counted inclusive. */
function plannedWeeks(planText, id) {
  const row = new RegExp(`^\\|\\s*${id}\\b[^|]*\\|\\s*(\\d+)\\s+to\\s+(\\d+)\\s*\\|`, 'm');
  const m = planText.match(row);
  assert.ok(m, `BUILD-PLAN.md has no weeks row for ${id}`);
  return Number(m[2]) - Number(m[1]) + 1;
}
/**
 * Values for the edits below, all derived from the sandbox copy of the real inputs so that they always
 * differ from them (a fixed number could one day equal the real one and turn "the edit shows up" into
 * a no-op). `p1Start` is twelve days after P0 started, nudged a day if it equals the real P1 start.
 */
function editedValues(sb) {
  const budget = JSON.parse(sb.readText('.claude/budget.json'));
  const phase = JSON.parse(sb.readText('docs/phase.json'));
  const p0Start = Date.parse(phase.started_at.P0);
  let p1Start = p0Start + 12 * 86400 * 1000;
  if (p1Start === Date.parse(phase.started_at.P1)) p1Start += 86400 * 1000;
  return {
    oldCap: budget.fable_cap_usd,
    newCap: budget.fable_cap_usd + 71,
    p0Budget: budget.phases.P0.budget_usd,
    oldP1Budget: budget.phases.P1.budget_usd,
    newP1Budget: budget.phases.P1.budget_usd + 75,
    p0Start,
    p1Start,
    p1Iso: new Date(p1Start).toISOString().replace('.000Z', 'Z'),
    oldP1Weeks: plannedWeeks(sb.readText('BUILD-PLAN.md'), 'P1'),
  };
}

describe(`${REBUILD} (@unit)`, () => {
  test('@INFRA-05 an edit to the Fable cap, a phase budget, a phase start or the planned weeks shows in the dashboard after one generation', async () => {
    await inSandbox((sb) => {
      assert.equal(sb.run().status, 0, 'first generation');
      const v = editedValues(sb);
      assert.ok(
        fableExprs(sb.dashboard()).includes(`vector(${v.oldCap})`),
        `baseline: the cap in .claude/budget.json is ${v.oldCap}`,
      );

      sb.editJson('.claude/budget.json', (b) => {
        b.fable_cap_usd = v.newCap;
        b.phases.P1.budget_usd = v.newP1Budget;
      });
      sb.editJson('docs/phase.json', (p) => {
        p.current_phase = 'P1';
        p.started_at.P1 = v.p1Iso;
        // A made-up P1 start must not sit after a real later start, so later phases are "not started".
        for (const id of Object.keys(p.started_at)) if (id > 'P1') p.started_at[id] = null;
      });
      const newWeeks = v.oldP1Weeks + 3;
      setWeeks(sb, 'P1', newWeeks);
      assert.equal(
        sb.run(['--check']).status,
        1,
        'before regenerating, --check must see the edits',
      );

      assert.equal(sb.run().status, 0, 'regeneration after the edits');
      const d = sb.dashboard();

      // Fable cap: both cap panels, and the amber (0.8 x cap) and red (cap) steps.
      for (const title of [T.fable, T.fableOverTime]) {
        const exprs = fableExprs(d, title);
        assert.ok(
          exprs.includes(`vector(${v.newCap})`),
          `"${title}" must use the new cap: ${exprs.join(' | ')}`,
        );
        assert.ok(!exprs.includes(`vector(${v.oldCap})`), `"${title}" still shows the old cap`);
      }
      const steps = panelByTitle(d, T.fable).fieldConfig.defaults.thresholds.steps.map(
        (s) => s.value,
      );
      assert.ok(steps.includes(v.newCap), `red step must be the new cap, got ${steps}`);
      assert.ok(
        steps.some((x) => x !== null && Math.abs(x - v.newCap * 0.8) < 1e-6),
        `amber step must be 80% of ${v.newCap}, got ${steps}`,
      );

      // Phase budget: P1 changed, P0 did not.
      const budgets = phaseTableExpr(d, 'C');
      assert.ok(
        budgets.includes(phaseConst(v.newP1Budget, 'P1')),
        `P1 budget ${v.newP1Budget} missing from the Phases table`,
      );
      assert.ok(
        !budgets.includes(phaseConst(v.oldP1Budget, 'P1')),
        `the old P1 budget ${v.oldP1Budget} is still there`,
      );
      assert.ok(budgets.includes(phaseConst(v.p0Budget, 'P0')), 'P0 budget must be unchanged');

      // Phase start: P1 starts when edited, P0 now ends then, P1 is planned for the new number of weeks.
      assert.ok(phaseTableExpr(d, 'A').includes(phaseConst(v.p1Start, 'P1')), 'P1 start missing');
      assert.ok(
        phaseTableExpr(d, 'A').includes(phaseConst(v.p0Start, 'P0')),
        'P0 start must be unchanged',
      );
      assert.ok(
        phaseTableExpr(d, 'B').includes(phaseConst(v.p1Start, 'P0')),
        'P0 must end where P1 starts',
      );
      assert.ok(
        phaseTableExpr(d, 'B').includes(phaseConst(v.p1Start + newWeeks * WEEK_MS, 'P1')),
        `P1 planned end must be its start plus ${newWeeks} weeks`,
      );
      assert.equal(
        variableByName(d, 'phase').current.value,
        'P1',
        'the phase variable follows current_phase',
      );

      assert.equal(sb.run(['--check']).status, 0, '--check passes once regenerated');
    });
  });

  test('@INFRA-05 --check passes on an identical file and on one that differs only in whitespace', async () => {
    await inSandbox((sb) => {
      sb.run();
      assert.equal(sb.run(['--check']).status, 0, 'identical file');
      const data = sb.dashboard();
      for (const [name, text] of [
        ['compact', JSON.stringify(data)],
        ['tab indented with trailing blank lines', `${JSON.stringify(data, null, '\t')}\n\n\n`],
      ]) {
        writeFileSync(sb.out, text);
        const r = sb.run(['--check']);
        assert.equal(r.status, 0, `${name} copy must still pass: ${r.stderr}`);
      }
    });
  });

  test('@INFRA-05 --check fails on a changed, a missing and an unreadable file, and never repairs it', async () => {
    await inSandbox((sb) => {
      sb.run();
      const good = sb.dashboard();
      const cases = [
        ['a changed title', JSON.stringify({ ...good, title: `${good.title} (edited)` }, null, 2)],
        ['one panel dropped', JSON.stringify({ ...good, panels: good.panels.slice(1) }, null, 2)],
        ['text that is not JSON', '{"title": "half sav'],
        ['an empty file', ''],
      ];
      for (const [name, text] of cases) {
        writeFileSync(sb.out, text);
        const r = sb.run(['--check']);
        assert.equal(r.status, 1, `${name}: --check must exit 1, got ${r.status}`);
        assert.match(r.stderr, /differs from the generated dashboard/, `${name}: message`);
        assert.equal(
          readFileSync(sb.out, 'utf8'),
          text,
          `${name}: --check must not rewrite the file`,
        );
      }
      rmSync(sb.out);
      assert.equal(sb.run(['--check']).status, 1, 'a missing file counts as drift');
      assert.equal(existsSync(sb.out), false, '--check must not create the missing file');
    });
  });

  test('@INFRA-05 --watch picks up an edit to each input without a restart', async () => {
    await inSandbox(async (sb) => {
      const w = sb.startWatch();
      try {
        await eventually(() => existsSync(sb.out), 'the first tick writes the dashboard');
        const v = editedValues(sb);
        assert.ok(fableExprs(sb.dashboard()).includes(`vector(${v.oldCap})`), 'baseline cap');

        sb.editJson('.claude/budget.json', (b) => {
          b.fable_cap_usd = v.newCap;
        });
        await eventually(
          () => fableExprs(sb.dashboard()).includes(`vector(${v.newCap})`),
          'the new Fable cap reaches the file',
        );

        const start = v.p1Start;
        sb.editJson('docs/phase.json', (p) => {
          p.started_at.P1 = v.p1Iso;
          for (const id of Object.keys(p.started_at)) if (id > 'P1') p.started_at[id] = null;
        });
        await eventually(
          () => phaseTableExpr(sb.dashboard(), 'A').includes(phaseConst(start, 'P1')),
          'the new phase start reaches the file',
        );

        const newWeeks = v.oldP1Weeks + 4;
        setWeeks(sb, 'P1', newWeeks);
        await eventually(
          () =>
            phaseTableExpr(sb.dashboard(), 'B').includes(
              phaseConst(start + newWeeks * WEEK_MS, 'P1'),
            ),
          'the new planned weeks reach the file',
        );

        assert.equal(
          w.child.exitCode,
          null,
          'the one watcher process is still running: no restart',
        );
        assert.equal(sb.run(['--check']).status, 0, 'the watched file passes --check');
      } finally {
        w.stop();
      }
    });
  });

  test('@INFRA-05 --watch writes only when the data changes and keeps the last good file when an input is half saved', async () => {
    await inSandbox(async (sb) => {
      const w = sb.startWatch();
      try {
        await eventually(
          () => existsSync(sb.out) && w.ticks() >= 1,
          'first write and one interval tick',
        );
        const data = sb.dashboard();
        const v = editedValues(sb);

        // Same data, different bytes: the watcher must leave the file exactly as it is.
        const reformatted = `${JSON.stringify(data, null, '\t')}\n`;
        writeFileSync(sb.out, reformatted);
        const seen = w.ticks();
        await eventually(() => w.ticks() >= seen + 3, 'three more ticks');
        assert.equal(
          readFileSync(sb.out, 'utf8'),
          reformatted,
          'a whitespace-only difference must not be rewritten',
        );

        // A half-saved budget file: logged, the last good dashboard stays, the process lives on.
        const good = sb.readText('.claude/budget.json');
        sb.writeText('.claude/budget.json', '{"fable_cap_usd": 3');
        await eventually(
          () => /kept the previous dashboard/.test(w.logs.err),
          'the failed read is logged',
        );
        assert.equal(w.child.exitCode, null, 'the watcher must survive a bad input');
        assert.equal(
          readFileSync(sb.out, 'utf8'),
          reformatted,
          'the last good file stays untouched',
        );

        // Saved properly: it recovers on its own.
        const fixedCap = v.oldCap + 72;
        const fixed = good.replace(/("fable_cap_usd":\s*)[\d.]+/, `$1${fixedCap}`);
        assert.notEqual(fixed, good, 'the fixed budget file must differ from the original');
        sb.writeText('.claude/budget.json', fixed);
        await eventually(
          () => fableExprs(sb.dashboard()).includes(`vector(${fixedCap})`),
          'the fixed input reaches the file',
        );
      } finally {
        w.stop();
      }
    });
  });

  test('@INFRA-05 a phase with no Weeks row in BUILD-PLAN.md stops the generator with a message that names the phase', async () => {
    // Phase ids come from the real budget file: remove the plan row of its last phase, and add a phase
    // one number past it. No phase id is assumed to exist.
    const phaseIds = Object.keys(repoJson('.claude/budget.json').phases);
    const lastId = phaseIds.at(-1);
    const extraId = `P${Math.max(...phaseIds.map((id) => Number(id.slice(1)))) + 1}`;
    const cases = [
      {
        what: `the ${lastId} row is removed from the plan`,
        id: lastId,
        breakIt: (sb) =>
          sb.writeText(
            'BUILD-PLAN.md',
            sb
              .readText('BUILD-PLAN.md')
              .split('\n')
              .filter((line) => !new RegExp(`^\\|\\s*${lastId}\\b`).test(line))
              .join('\n'),
          ),
      },
      {
        what: `a phase ${extraId} is added to the budget but not to the plan`,
        id: extraId,
        breakIt: (sb) =>
          sb.editJson('.claude/budget.json', (b) => {
            b.phases[extraId] = { name: 'Extra', budget_usd: 10 };
          }),
      },
    ];
    for (const { what, id, breakIt } of cases) {
      await inSandbox((sb) => {
        sb.run();
        const good = readFileSync(sb.out, 'utf8');
        breakIt(sb);
        for (const mode of [[], ['--check']]) {
          const r = sb.run(mode);
          assert.notEqual(
            r.status,
            0,
            `${what}: generator ${mode.join(' ')} must fail, not default`,
          );
          assert.match(
            r.stderr,
            new RegExp(`BUILD-PLAN\\.md has no "Weeks" row for ${id}\\b`),
            `${what}: the message must name ${id}. stderr: ${r.stderr.slice(0, 300)}`,
          );
        }
        assert.equal(
          readFileSync(sb.out, 'utf8'),
          good,
          `${what}: the last good dashboard must stay`,
        );
      });
    }
  });

  // Contract for the entry guard at the foot of generate.mjs (finding B of the round-1 code review): it
  // must compare the script's REAL path with the module URL. Node hands the guard the symlinked path in
  // argv[1] but the resolved one in import.meta.url, so a plain comparison is false, main() never runs
  // and the script exits 0 having done nothing: a write that writes nothing, and a drift check that
  // passes a tampered file. Both are tested through a linked script file and a linked checkout folder.
  test('@INFRA-05 the write mode writes the dashboard when the generator is reached through a symlink', async () => {
    await inSandbox((sb) => {
      for (const [how, script] of Object.entries(sb.symlinkedGenerators())) {
        rmSync(sb.out, { force: true });
        const written = sb.runScript(script);
        assert.equal(written.status, 0, `${how}: write mode must exit 0: ${written.stderr}`);
        assert.equal(existsSync(sb.out), true, `${how}: write mode must write the dashboard file`);
        assert.equal(sb.run(['--check']).status, 0, `${how}: the file it wrote must pass --check`);
      }
    });
  });

  test('@INFRA-05 --check fails on a tampered or missing dashboard when the generator is reached through a symlink', async () => {
    await inSandbox((sb) => {
      sb.run();
      const good = sb.dashboard();
      const tampered = JSON.stringify({ ...good, title: `${good.title} (edited by hand)` });
      for (const [how, script] of Object.entries(sb.symlinkedGenerators())) {
        writeFileSync(sb.out, tampered);
        const checked = sb.runScript(script, ['--check']);
        assert.equal(checked.status, 1, `${how}: --check on a tampered file must exit 1`);
        assert.match(checked.stderr, /differs from the generated dashboard/, `${how}: message`);
        assert.equal(readFileSync(sb.out, 'utf8'), tampered, `${how}: --check must not rewrite`);

        rmSync(sb.out);
        assert.equal(
          sb.runScript(script, ['--check']).status,
          1,
          `${how}: a missing file is drift`,
        );
        assert.equal(existsSync(sb.out), false, `${how}: --check must not create the file`);
      }
    });
  });

  test('@INFRA-05 the spend-dashboard compose service runs the generator in watch mode, health-checks it with --check and mounts the inputs read-only', () => {
    const r = spawnSync(
      'docker',
      [
        'compose',
        '--env-file',
        join(ROOT, '.env.example'),
        '-f',
        join(ROOT, 'docker-compose.yml'),
        'config',
        '--format',
        'json',
      ],
      { encoding: 'utf8', timeout: 60_000 },
    );
    assert.equal(r.status, 0, `docker compose config failed: ${r.stderr}`);
    const services = JSON.parse(r.stdout).services;
    const svc = services['spend-dashboard'];
    assert.ok(svc, 'docker-compose.yml has no spend-dashboard service');

    assert.deepEqual(svc.command, ['node', 'scripts/spend-dashboard/generate.mjs', '--watch']);
    assert.equal(svc.working_dir, '/repo');
    assert.deepEqual(svc.healthcheck?.test, [
      'CMD',
      'node',
      'scripts/spend-dashboard/generate.mjs',
      '--check',
    ]);
    assert.equal(svc.restart, 'unless-stopped', 'a crashed watcher must come back');
    assert.equal(svc.network_mode, 'none');
    assert.equal(svc.read_only, true);

    // Each file the generator reads must be visible inside the container at the same relative path, read-only.
    const binds = svc.volumes.map((v) => ({ ...v, rel: v.source.replace(`${ROOT}/`, '') }));
    const inputs = [
      'docs/phase.json',
      '.claude/budget.json',
      'BUILD-PLAN.md',
      'scripts/spend-dashboard/generate.mjs',
    ];
    for (const input of inputs) {
      const mount = binds.find((m) => input === m.rel || input.startsWith(`${m.rel}/`));
      assert.ok(mount, `no mount carries ${input}`);
      assert.equal(mount.target, `/repo/${mount.rel}`, `${input}: mounted at the wrong path`);
      assert.equal(mount.read_only, true, `${input}: must be mounted read-only (${mount.rel})`);
    }

    // The one writable mount is the dashboards folder, and it is the folder Grafana reads from.
    const writable = binds.filter((m) => !m.read_only);
    assert.deepEqual(
      writable.map((m) => m.rel),
      ['infra/grafana/dashboards'],
      'only the dashboards folder may be writable',
    );
    assert.equal(writable[0].target, '/repo/infra/grafana/dashboards');
    const grafana = (services['otel-lgtm'].volumes ?? []).find(
      (v) => v.target === '/otel-lgtm/helpdesk-dashboards',
    );
    assert.ok(grafana, 'otel-lgtm must mount the dashboards folder');
    assert.equal(grafana.source, writable[0].source, 'the generator writes where Grafana reads');
  });

  test('@INFRA-05 pnpm verify regenerates the dashboard before the static tests, locally and in CI, and the file is git-ignored', () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

    // `verify` runs the step that holds the static tests.
    const verifySh = readFileSync(join(ROOT, 'scripts', 'verify.sh'), 'utf8');
    assert.equal(pkg.scripts.verify, 'bash scripts/verify.sh');
    const steps =
      verifySh
        .match(/^STEPS=\(([^)]*)\)/m)?.[1]
        .trim()
        .split(/\s+/) ?? [];
    assert.ok(steps.includes('test:infra-static'), `verify.sh steps are: ${steps.join(' ')}`);

    // That step generates first (a plain run, which writes), then runs the INFRA-05 static tests.
    const parts = pkg.scripts['test:infra-static'].split('&&').map((c) => c.trim());
    const gen = parts.findIndex((c) => c === 'node scripts/spend-dashboard/generate.mjs');
    const tests = parts.findIndex(
      (c) => c.startsWith('node --test ') && c.includes('tests/infra/INFRA-05.static.test.mjs'),
    );
    assert.ok(
      gen >= 0,
      `test:infra-static must run the generator without --check: ${parts.join(' && ')}`,
    );
    assert.ok(tests >= 0, 'test:infra-static must run the INFRA-05 static tests');
    assert.ok(gen < tests, 'the generator must run before the static tests');
    assert.ok(
      pkg.scripts['test:infra-prometheus'].startsWith(
        'node scripts/spend-dashboard/generate.mjs && ',
      ),
      'the Prometheus suite also regenerates first',
    );

    // CI runs exactly that command.
    const workflow = readFileSync(join(ROOT, '.github', 'workflows', 'verify.yml'), 'utf8');
    assert.match(workflow, /^\s*run:\s*pnpm verify\s*$/m, 'verify.yml must run `pnpm verify`');

    // A clean checkout has no dashboard file: it is ignored by git and nothing tracks it.
    const rel = 'infra/grafana/dashboards/build-spend.json';
    assert.equal(
      spawnSync('git', ['check-ignore', '-q', rel], { cwd: ROOT }).status,
      0,
      `${rel} must be git-ignored`,
    );
    const tracked = spawnSync('git', ['ls-files', rel], {
      cwd: ROOT,
      encoding: 'utf8',
    }).stdout.trim();
    assert.equal(tracked, '', `${rel} must not be tracked`);
  });
});
