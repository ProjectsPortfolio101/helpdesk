// Generates infra/grafana/dashboards/build-spend.json, the "Build spend" Grafana dashboard (INFRA-05).
// Phase windows come from docs/phase.json, budgets and the Fable cap from .claude/budget.json, and
// planned phase lengths from the BUILD-PLAN.md table; all three are read-only here.
// Usage: node scripts/spend-dashboard/generate.mjs            write the dashboard
//        node scripts/spend-dashboard/generate.mjs --check    exit 1 when the committed file differs
//        add --file <path> to read or write another file (the drift test uses a tampered copy)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import * as prettier from 'prettier';

const ROOT = resolve(import.meta.dirname, '..', '..');
const OUT = join(ROOT, 'infra', 'grafana', 'dashboards', 'build-spend.json');

const readJson = (rel) => JSON.parse(readFileSync(join(ROOT, rel), 'utf8'));

// ---------------------------------------------------------------------------------------------
// Inputs: phases (id, name, budget, start, planned end) and the Fable cap.
// ---------------------------------------------------------------------------------------------

/**
 * Reads the three repo files and returns one record per phase plus the Fable cap.
 * `start` is epoch seconds or null (not started); `end` is the next phase's start, or null while
 * the phase is open; `plannedEnd` is start + planned weeks (BUILD-PLAN.md "Weeks" column).
 * Throws when BUILD-PLAN.md has no row for a phase, so a silent default never hides a mismatch.
 */
export function loadInputs() {
  const budget = readJson('.claude/budget.json');
  const phaseFile = readJson('docs/phase.json');
  const plan = readFileSync(join(ROOT, 'BUILD-PLAN.md'), 'utf8');
  const ids = Object.keys(budget.phases);
  const weeks = {};
  for (const id of ids) {
    const m = plan.match(
      new RegExp(`^\\|\\s*${id}\\b[^|]*\\|\\s*(\\d+)\\s+to\\s+(\\d+)\\s*\\|`, 'm'),
    );
    if (!m) throw new Error(`BUILD-PLAN.md has no "Weeks" row for ${id}`);
    weeks[id] = Number(m[2]) - Number(m[1]) + 1;
  }
  const epoch = (iso) => (iso ? Math.floor(Date.parse(iso) / 1000) : null);
  const phases = ids.map((id, i) => {
    const start = epoch(phaseFile.started_at[id]);
    const nextStart = epoch(phaseFile.started_at[ids[i + 1]]);
    return {
      id,
      name: budget.phases[id].name,
      budget: budget.phases[id].budget_usd,
      start,
      end: start === null ? null : nextStart,
      plannedEnd: start === null ? null : start + weeks[id] * 7 * 86400,
      startIso: phaseFile.started_at[id],
    };
  });
  return { phases, fableCap: budget.fable_cap_usd, current: phaseFile.current_phase };
}

// ---------------------------------------------------------------------------------------------
// PromQL building blocks
// ---------------------------------------------------------------------------------------------

/** Every cost or token selector carries these three matchers so every panel can be sliced. */
const F = 'agent_name=~"$agent",model=~"$model",effort=~"$effort"';
const sel = (metric, extra = '') => `${metric}{${F}${extra ? `,${extra}` : ''}}`;
const COST = sel('claude_code_cost_usage_total');
const TOK = (type) =>
  sel('claude_code_token_usage_total', `type${type.includes('|') ? '=~' : '='}"${type}"`);
const TOK_IN = TOK('input|cacheRead|cacheCreation');
const TOK_ALL = TOK('input|output|cacheRead|cacheCreation');
// Active time, pull requests and commits are recorded without model or effort, so only the agent
// matcher applies to them (a model filter would silently empty the panel).
const AGENT_ONLY = 'agent_name=~"$agent"';
const ACTIVE = `claude_code_active_time_total{${AGENT_ONLY}}`;
const PRS = `claude_code_pull_request_count_total{${AGENT_ONLY}}`;
const COMMITS = `claude_code_commit_count_total{${AGENT_ONLY}}`;
/** All recorded history; the stack keeps 180 days of Prometheus data (docker-compose.yml). */
const ALL = '180d';

const inc = (selector, range = '$__range') => `increase(${selector}[${range}])`;
/** Shows the empty agent_name of the orchestrator's own session as "orchestrator". */
const orch = (e) => `label_replace(${e}, "agent_name", "orchestrator", "agent_name", "^$")`;
const spendNow = `sum(${inc(COST)})`;
/** One fill-in-the-blank vector per phase, labelled `phase`, merged with `or`. */
const perPhase = (phases, valueOf) =>
  phases
    .map((p) => {
      const v = valueOf(p);
      return v === null ? null : `label_replace(${v}, "phase", "${p.id}", "", "")`;
    })
    .filter(Boolean)
    .join(' or ');

/**
 * Picks one number per selected phase from the generated phase list, using the `phase` variable as a
 * regex over the phase ids. `agg` collapses the selection (All sums budgets, takes the earliest start).
 */
function phaseParam(phases, field, agg) {
  const list = perPhase(phases, (p) => (p[field] === null ? null : `vector(${p[field]})`));
  return `${agg}(label_replace(${list}, "sel", "1", "phase", "$phase") and on(sel) label_replace(vector(1), "sel", "1", "", ""))`;
}

/** Spend of one phase in USD: counter growth between the phase start and its end (or now). */
function phaseSpend(p, selector = COST, by = '') {
  const s = (at) => `sum${by}(increase(${selector}[${ALL}]${at}))`;
  const up = s(p.end === null ? '' : ` @ ${p.end}`);
  const down = s(` @ ${p.start}`);
  return by
    ? `(${up} - (${down} or ${up} * 0))`
    : `((${up} - (${down} or vector(0))) or vector(0))`;
}

/** Cost per unit of work per agent; an agent with none shows NaN ("n/a"), never a missing row. */
function perUnit(num, den) {
  const den0 = `(${den} or ${num} * 0)`;
  return orch(`${num} / ((${den0} > 0) or (${den0} * NaN))`);
}

// ---------------------------------------------------------------------------------------------
// Presentation constants
// ---------------------------------------------------------------------------------------------

const DS = { type: 'prometheus', uid: 'prometheus' };
/** Verdict colours: neutral under 80% of budget, amber from 80, red from 100, the same everywhere. */
const NEUTRAL = 'blue';
const AMBER = 'orange';
const RED = 'red';
const PCT_STEPS = [
  { color: NEUTRAL, value: null },
  { color: AMBER, value: 80 },
  { color: RED, value: 100 },
];
const MODEL_COLOURS = {
  fable: '#8B5CF6',
  opus: '#0EA5E9',
  sonnet: '#10B981',
  haiku: '#F472B6',
};
const AGENT_COLOURS = {
  orchestrator: '#94A3B8',
  architect: '#8B5CF6',
  'backend-dev': '#0EA5E9',
  'code-reviewer': '#F59E0B',
  'devops-engineer': '#14B8A6',
  'docs-writer': '#A3E635',
  'frontend-dev': '#EC4899',
  'realtime-dev': '#F97316',
  'security-reviewer': '#EF4444',
  'test-engineer': '#22C55E',
  'ai-engineer': '#6366F1',
  'product-researcher': '#06B6D4',
  'product-designer': '#D946EF',
};

const colourOverride = (matcherId, options, colour) => ({
  matcher: { id: matcherId, options },
  properties: [{ id: 'color', value: { mode: 'fixed', fixedColor: colour } }],
});
const modelColours = () =>
  Object.entries(MODEL_COLOURS).map(([m, c]) => colourOverride('byRegexp', `.*${m}.*`, c));
const agentColours = () =>
  Object.entries(AGENT_COLOURS).map(([a, c]) => colourOverride('byName', a, c));
const unitOverride = (matcherId, options, unit, decimals) => ({
  matcher: { id: matcherId, options },
  properties: [
    { id: 'unit', value: unit },
    ...(decimals === undefined ? [] : [{ id: 'decimals', value: decimals }]),
  ],
});
const usd = (name) => unitOverride('byName', name, 'currencyUSD', 2);
const NAN_MAPPING = {
  type: 'special',
  options: { match: 'nan', result: { text: 'n/a', color: 'text' } },
};

let nextId = 1;
const target = (refId, expr, extra = {}) => ({
  refId,
  datasource: DS,
  expr,
  instant: true,
  range: false,
  ...extra,
});
const rangeTarget = (refId, expr, extra = {}) =>
  target(refId, expr, { instant: false, range: true, ...extra });
const tableTarget = (refId, expr) => target(refId, expr, { format: 'table' });

/** Common panel frame: id, title, plain-English description, grid position, data source. */
function panel(type, title, description, [x, y, w, h], rest) {
  return {
    id: nextId++,
    type,
    title,
    description,
    gridPos: { x, y, w, h },
    datasource: DS,
    ...rest,
  };
}
const row = (title, y) => ({
  id: nextId++,
  type: 'row',
  title,
  collapsed: false,
  gridPos: { x: 0, y, w: 24, h: 1 },
  panels: [],
});

/**
 * UK day/month/year dates. Grafana has no built-in UK unit (the id "dateTimeAsUK" renders as literal
 * text), so a custom moment format is used; UK_NOTE keeps the name searchable in panel descriptions.
 */
const UK_DATE = 'time:DD/MM/YYYY HH:mm';
const UK_NOTE = ' Dates are in UK format (dateTimeAsUK).';
const money = { unit: 'currencyUSD', decimals: 2 };

function stat(title, description, pos, targets, o = {}) {
  return panel('stat', title, description, pos, {
    targets,
    fieldConfig: {
      defaults: {
        ...money,
        color: { mode: 'thresholds' },
        thresholds: { mode: 'absolute', steps: [{ color: NEUTRAL, value: null }] },
        mappings: [],
        ...o.defaults,
      },
      overrides: o.overrides ?? [],
    },
    options: {
      reduceOptions: { calcs: ['lastNotNull'], fields: '', values: false },
      colorMode: 'value',
      graphMode: 'none',
      textMode: 'auto',
      justifyMode: 'center',
      ...o.options,
    },
    ...(o.timeFrom ? { timeFrom: o.timeFrom, hideTimeOverride: true } : {}),
  });
}

/** Table over several instant queries, merged on their shared labels and renamed to readable columns. */
function table(title, description, pos, targets, rename, o = {}) {
  const hidden = Object.fromEntries(['Time', ...(o.hide ?? [])].map((k) => [k, true]));
  return panel('table', title, description, pos, {
    targets,
    transformations: [
      { id: 'merge', options: {} },
      ...(o.extra ?? []),
      {
        id: 'organize',
        options: {
          excludeByName: hidden,
          indexByName: Object.fromEntries(Object.keys(rename).map((k, i) => [k, i])),
          renameByName: rename,
        },
      },
      ...(o.limit ? [{ id: 'limit', options: { limitField: o.limit } }] : []),
    ],
    fieldConfig: {
      defaults: {
        custom: { align: 'auto', minWidth: 40, cellOptions: { type: 'auto' } },
        mappings: [NAN_MAPPING],
      },
      overrides: o.overrides ?? [],
    },
    options: { showHeader: true, sortBy: o.sortBy ?? [], cellHeight: 'sm' },
  });
}

/** Matrix table: rows by one label, columns by another, dollars (or the given unit) in the cells. */
function matrix(title, description, pos, expr, rowField, columnField, o = {}) {
  return panel('table', title, description, pos, {
    targets: [tableTarget('A', expr)],
    transformations: [
      ...(o.before ?? []),
      {
        id: 'groupingToMatrix',
        options: { rowField, columnField, valueField: o.valueField ?? 'Value' },
      },
    ],
    fieldConfig: {
      defaults: {
        ...money,
        color: { mode: 'continuous-blues' },
        custom: { align: 'right', cellOptions: { type: 'color-background', mode: 'gradient' } },
        mappings: [],
      },
      overrides: [],
    },
    options: { showHeader: true, cellHeight: 'sm' },
  });
}

const PHASE_LINK_DESC =
  'Pick the phase here and open the same phase from the links at the top of the page, which set the time range.';

// ---------------------------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------------------------

/** Builds the whole dashboard object from the repo inputs. Pure: same inputs, same output. */
export function buildDashboard({ phases, fableCap, current }) {
  nextId = 1;
  const started = phases.filter((p) => p.start !== null);
  const cur = phases.find((p) => p.id === current) ?? started[0];
  const B = phaseParam(phases, 'budget', 'sum');
  const S = phaseParam(phases, 'start', 'min');
  const PE = phaseParam(phases, 'plannedEnd', 'max');
  const spent = spendNow;
  const burn7 = `(sum(${inc(COST, '7d')}) / clamp_max((vector(time()) - ${S}) / 86400, 7))`;
  const daysLeft = `clamp_min((${PE} - vector(time())) / 86400, 0)`;
  const forecast = `(${spent} + ${burn7} * ${daysLeft})`;
  const allProject = `sum(${inc(COST, ALL)})`;
  const ORCH_COST = sel('claude_code_cost_usage_total', 'agent_name=""');
  const fableSel = sel('claude_code_cost_usage_total', 'model=~"claude-fable.*"');

  const panels = [];
  const add = (...p) => panels.push(...p);

  // ---- Headline strip: ten numbers, two rows of five --------------------------------------
  add(row('Headline', 0));
  add(
    stat(
      'Phase spend vs budget',
      `Spend in the selected time range next to the phase budget. Good is spend well under the budget for how far through the phase you are. ${PHASE_LINK_DESC}`,
      [0, 1, 6, 4],
      [target('A', spent, { legendFormat: 'Spent' }), target('B', B, { legendFormat: 'Budget' })],
      { options: { textMode: 'value_and_name' } },
    ),
    stat(
      'Budget used (%)',
      'Share of the phase budget already spent. Good is under 80% (blue); 80% to 100% is amber, and 100% or more is red, the same colours as the verdict everywhere on the page.',
      [6, 1, 4, 4],
      [
        target('A', `100 * ${spent} / ${B}`, { legendFormat: 'Used' }),
        target('B', spent, { legendFormat: 'Spent' }),
      ],
      {
        defaults: {
          unit: 'percent',
          decimals: 0,
          min: 0,
          thresholds: { mode: 'absolute', steps: PCT_STEPS },
        },
        overrides: [
          {
            matcher: { id: 'byName', options: 'Spent' },
            properties: [
              { id: 'unit', value: 'currencyUSD' },
              { id: 'decimals', value: 2 },
              {
                id: 'thresholds',
                value: { mode: 'absolute', steps: [{ color: NEUTRAL, value: null }] },
              },
            ],
          },
        ],
        options: { textMode: 'value_and_name', colorMode: 'background' },
      },
    ),
    stat(
      'Budget left (USD)',
      'Dollars left before the phase budget runs out. Good is a positive number that lasts to the end of the phase; red means the budget is already spent.',
      [10, 1, 4, 4],
      [target('A', `${B} - ${spent}`, { legendFormat: 'Left' })],
      {
        defaults: {
          thresholds: {
            mode: 'absolute',
            steps: [
              { color: RED, value: null },
              { color: NEUTRAL, value: 0 },
            ],
          },
        },
      },
    ),
    stat(
      'Spend today',
      'Spend since midnight, with the same period earlier for comparison when "compare" is on. Good is a day at or below your recent daily average.',
      [14, 1, 5, 4],
      [
        target('A', spent, { legendFormat: 'Today' }),
        target('B', `sum(increase(${COST}[$__range] offset $compare))`, {
          legendFormat: 'Compare period',
        }),
      ],
      { timeFrom: 'now/d', options: { textMode: 'value_and_name' } },
    ),
    stat(
      'Spend last 7 days',
      'Spend over the last seven days, with the seven days before for comparison when "compare" is on. Good is a steady or falling line, not a sudden jump.',
      [19, 1, 5, 4],
      [
        target('A', spent, { legendFormat: 'Last 7 days' }),
        target('B', `sum(increase(${COST}[$__range] offset $compare))`, {
          legendFormat: 'Compare period',
        }),
      ],
      { timeFrom: '7d', options: { textMode: 'value_and_name' } },
    ),
    stat(
      'Dollars per active hour',
      'Dollars spent for every hour a person had Claude Code open and working. Good is a steady figure; a rising one means the agents spend more for the same hands-on time. Active time is only recorded for the whole build, so this panel does not follow the agent, model or effort filters on the time side.',
      [0, 5, 4, 4],
      [
        target('A', `${spent} / (sum(increase(claude_code_active_time_total[$__range])) / 3600)`, {
          legendFormat: 'Per active hour',
        }),
      ],
    ),
    stat(
      'Forecast landing spend',
      'Where the phase spend lands if the last seven days of daily spend carry on to the planned end of the phase. Good is a figure under the phase budget; amber from 80% of budget, red from 100%.',
      [4, 5, 5, 4],
      [
        target('A', forecast, { legendFormat: 'Forecast' }),
        target('B', B, { legendFormat: 'Budget' }),
      ],
      {
        defaults: {
          thresholds: { mode: 'absolute', steps: PCT_STEPS.map((s) => ({ ...s })) },
        },
        options: { textMode: 'value_and_name' },
        overrides: [
          {
            matcher: { id: 'byName', options: 'Forecast' },
            properties: [
              {
                id: 'thresholds',
                value: {
                  mode: 'absolute',
                  steps: [{ color: NEUTRAL, value: null }],
                },
              },
            ],
          },
        ],
      },
    ),
    stat(
      'Budget runs out on',
      'The date the phase budget is used up if spend continues at the last seven days daily rate. Good is a date after the planned end of the phase; today means it is already spent.' +
        UK_NOTE,
      [9, 5, 5, 4],
      [
        target('A', `(vector(time()) + clamp_min(${B} - ${spent}, 0) / ${burn7} * 86400) * 1000`, {
          legendFormat: 'Runs out',
        }),
        target('B', `${B} - ${spent}`, { legendFormat: 'Left to spend' }),
      ],
      {
        defaults: { unit: UK_DATE, decimals: undefined },
        options: { textMode: 'value_and_name' },
        overrides: [usd('Left to spend')],
      },
    ),
    stat(
      'Total project spend',
      'Everything the build has cost so far across all phases. Good is a total that stays inside the sum of the phase budgets.',
      [14, 5, 5, 4],
      [target('A', allProject, { legendFormat: 'Project' })],
    ),
    stat(
      'Fable spend vs cap',
      `Spend on the Fable model for the whole project against its cap of ${fableCap} dollars. The architect stops when it is reached. Good is well under the cap; amber from 80%, red at the cap.`,
      [19, 5, 5, 4],
      [
        target('A', `(sum(${inc(fableSel, ALL)}) or vector(0))`, { legendFormat: 'Fable' }),
        target('B', `vector(${fableCap})`, { legendFormat: 'Cap' }),
      ],
      {
        defaults: {
          thresholds: {
            mode: 'absolute',
            steps: [
              { color: NEUTRAL, value: null },
              { color: AMBER, value: fableCap * 0.8 },
              { color: RED, value: fableCap },
            ],
          },
        },
        options: { textMode: 'value_and_name' },
        overrides: [
          {
            matcher: { id: 'byName', options: 'Cap' },
            properties: [
              {
                id: 'thresholds',
                value: { mode: 'absolute', steps: [{ color: NEUTRAL, value: null }] },
              },
            ],
          },
        ],
      },
    ),
  );

  // ---- Phases ----------------------------------------------------------------------------
  add(row('Phases and budget', 9));
  const phaseRows = (valueOf) => perPhase(phases, valueOf);
  const rate7For = (p) =>
    `(sum(${inc(COST, '7d')}) / clamp_max(vector((time() - ${p.start}) / 86400), 7))`;
  const usedOf = (p) => `(${phaseSpend(p)} * 100 / ${p.budget})`;
  const phaseTable = table(
    'Phases',
    'One row per phase with its dates, budget, spend, share used, dollars left, forecast at completion and a verdict. Good is "on track" (under 80% of budget); "watch" is 80% and over, "over" is 100% and over. Start and end dates come from docs/phase.json; the end of the open phase is its planned end.' +
      UK_NOTE,
    [0, 10, 24, 9],
    [
      tableTarget(
        'A',
        phaseRows((p) => (p.start === null ? null : `vector(${p.start * 1000})`)),
      ),
      tableTarget(
        'B',
        phaseRows((p) => {
          const end = p.end ?? p.plannedEnd;
          return end === null ? null : `vector(${end * 1000})`;
        }),
      ),
      tableTarget(
        'C',
        phaseRows((p) => `vector(${p.budget})`),
      ),
      tableTarget(
        'D',
        phaseRows((p) => (p.start === null ? null : phaseSpend(p))),
      ),
      tableTarget(
        'E',
        phaseRows((p) => (p.start === null ? null : usedOf(p))),
      ),
      tableTarget(
        'F',
        phaseRows((p) => (p.start === null ? null : `(${p.budget} - ${phaseSpend(p)})`)),
      ),
      tableTarget(
        'G',
        phaseRows((p) => {
          if (p.start === null) return null;
          if (p.end !== null) return phaseSpend(p);
          const left = `clamp_min((${p.plannedEnd} - vector(time())) / 86400, 0)`;
          return `(${phaseSpend(p)} + ${rate7For(p)} * ${left})`;
        }),
      ),
      tableTarget(
        'H',
        phaseRows((p) => (p.start === null ? null : usedOf(p))),
      ),
    ],
    {
      phase: 'Phase',
      'Value #A': 'Start',
      'Value #B': 'End',
      'Value #C': 'Budget',
      'Value #D': 'Spend',
      'Value #E': 'Used (%)',
      'Value #F': 'Left',
      'Value #G': 'Forecast',
      'Value #H': 'Verdict',
    },
    {
      overrides: [
        unitOverride('byName', 'Start', UK_DATE),
        unitOverride('byName', 'End', UK_DATE),
        usd('Budget'),
        usd('Spend'),
        usd('Left'),
        usd('Forecast'),
        {
          matcher: { id: 'byName', options: 'Used (%)' },
          properties: [
            { id: 'unit', value: 'percent' },
            { id: 'decimals', value: 0 },
            { id: 'thresholds', value: { mode: 'absolute', steps: PCT_STEPS } },
            { id: 'custom.cellOptions', value: { type: 'color-text' } },
          ],
        },
        {
          matcher: { id: 'byName', options: 'Verdict' },
          properties: [
            { id: 'thresholds', value: { mode: 'absolute', steps: PCT_STEPS } },
            { id: 'custom.cellOptions', value: { type: 'color-text' } },
            {
              id: 'mappings',
              value: [
                {
                  type: 'range',
                  options: { from: 0, to: 79.999, result: { text: 'on track', color: NEUTRAL } },
                },
                {
                  type: 'range',
                  options: { from: 80, to: 99.999, result: { text: 'watch', color: AMBER } },
                },
                {
                  type: 'range',
                  options: { from: 100, to: 100000, result: { text: 'over', color: RED } },
                },
              ],
            },
          ],
        },
      ],
    },
  );
  add(phaseTable);
  add(
    panel(
      'barchart',
      'Spend per phase by model',
      'Dollars spent in each phase, split by model, so the shape of the whole build reads at a glance. Good is spend that matches the plan: design-heavy phases lean on Fable and Opus, build phases on Sonnet.',
      [0, 19, 24, 8],
      {
        targets: [
          tableTarget(
            'A',
            perPhase(started, (p) => phaseSpend(p, COST, ' by (model)')),
          ),
        ],
        transformations: [
          {
            id: 'groupingToMatrix',
            options: { rowField: 'phase', columnField: 'model', valueField: 'Value' },
          },
        ],
        fieldConfig: {
          defaults: {
            ...money,
            color: { mode: 'palette-classic' },
            custom: { stacking: { mode: 'normal', group: 'A' }, fillOpacity: 80 },
          },
          overrides: modelColours(),
        },
        options: { stacking: 'normal', legend: { displayMode: 'list', placement: 'bottom' } },
      },
    ),
  );

  // ---- Agents ----------------------------------------------------------------------------
  add(row('By agent', 19));
  const perRun = `sum by (agent_name, session_id) (${inc(COST)}) > 0`;
  const agentTable = table(
    'Agents',
    'Every agent ranked by dollars, with its share, runs (distinct sessions), average and median per run, its most expensive run, tokens in and out in millions, cache-read share, active hours and dollars per pull request. Good is a cheap median run and a high cache-read share. Active hours are recorded for the main session only, and pull requests only where Claude Code names the agent, so other rows show a dash.',
    [0, 20, 24, 11],
    [
      tableTarget('A', orch(`sum by (agent_name) (${inc(COST)})`)),
      tableTarget('B', orch(`sum by (agent_name) (${inc(COST)}) / scalar(sum(${inc(COST)}))`)),
      tableTarget('C', orch(`count by (agent_name) (${perRun})`)),
      tableTarget('D', orch(`avg by (agent_name) (${perRun})`)),
      tableTarget('E', orch(`quantile by (agent_name) (0.5, ${perRun})`)),
      tableTarget('F', orch(`max by (agent_name) (${perRun})`)),
      tableTarget('G', orch(`sum by (agent_name) (${inc(TOK_IN)}) / 1e6`)),
      tableTarget('H', orch(`sum by (agent_name) (${inc(TOK('output'))}) / 1e6`)),
      tableTarget(
        'I',
        orch(
          `sum by (agent_name) (${inc(TOK('cacheRead'))}) / sum by (agent_name) (${inc(TOK_IN)})`,
        ),
      ),
      tableTarget('J', orch(`sum by (agent_name) (${inc(ACTIVE)}) / 3600`)),
      tableTarget(
        'K',
        perUnit(`sum by (agent_name) (${inc(COST)})`, `sum by (agent_name) (${inc(PRS)})`),
      ),
    ],
    {
      agent_name: 'Agent',
      'Value #A': 'Dollars',
      'Value #B': 'Share',
      'Value #C': 'Runs',
      'Value #D': 'Average per run',
      'Value #E': 'Median per run',
      'Value #F': 'Most expensive run',
      'Value #G': 'Tokens in (M)',
      'Value #H': 'Tokens out (M)',
      'Value #I': 'Cache-read share',
      'Value #J': 'Active hours',
      'Value #K': 'Dollars per pull request',
    },
    {
      sortBy: [{ displayName: 'Dollars', desc: true }],
      overrides: [
        usd('Dollars'),
        usd('Average per run'),
        usd('Median per run'),
        usd('Most expensive run'),
        usd('Dollars per pull request'),
        unitOverride('byName', 'Share', 'percentunit', 0),
        unitOverride('byName', 'Cache-read share', 'percentunit', 0),
        unitOverride('byName', 'Runs', 'none', 0),
        unitOverride('byName', 'Tokens in (M)', 'none', 2),
        unitOverride('byName', 'Tokens out (M)', 'none', 2),
        unitOverride('byName', 'Active hours', 'none', 1),
      ],
    },
  );
  add(agentTable);
  add(
    panel(
      'bargauge',
      'Spend by agent',
      'The same ranking as the table as bars, one colour per agent that matches every other panel. Good is spend that follows the work: a few agents leading is normal, one agent far ahead of its role is not.',
      [0, 31, 10, 9],
      {
        targets: [
          target('A', orch(`sum by (agent_name) (${inc(COST)})`), {
            legendFormat: '{{agent_name}}',
          }),
        ],
        fieldConfig: {
          defaults: { ...money, color: { mode: 'palette-classic' } },
          overrides: agentColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
  );
  add(
    panel(
      'timeseries',
      'Daily spend by agent',
      'Dollars per day stacked by agent, so a sudden climb has a name on it. Good is a flat or gently moving stack; a tall new colour means one agent suddenly spent far more.',
      [10, 31, 14, 9],
      {
        targets: [
          rangeTarget('A', orch(`sum by (agent_name) (${inc(COST, '1d')})`), {
            legendFormat: '{{agent_name}}',
            interval: '1d',
          }),
        ],
        fieldConfig: {
          defaults: {
            ...money,
            color: { mode: 'palette-classic' },
            custom: {
              drawStyle: 'bars',
              fillOpacity: 80,
              lineWidth: 1,
              stacking: { mode: 'normal', group: 'A' },
            },
          },
          overrides: agentColours(),
        },
        options: { legend: { displayMode: 'table', placement: 'right', calcs: ['sum'] } },
      },
    ),
  );

  // ---- Models ----------------------------------------------------------------------------
  add(row('By model', 40));
  add(
    panel(
      'bargauge',
      'Spend by model',
      'Dollars by model in the selected range. Good is most of the money on the models chosen for each role; a dear model taking a large share of cheap work is a bad sign.',
      [0, 41, 7, 8],
      {
        targets: [target('A', `sum by (model) (${inc(COST)})`, { legendFormat: '{{model}}' })],
        fieldConfig: {
          defaults: { ...money, color: { mode: 'palette-classic' } },
          overrides: modelColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
    panel(
      'bargauge',
      'Tokens by model',
      'Tokens by model in millions (input, output and cache together). Good is volume that lines up with the dollars; a model with many tokens and few dollars is cheap to run.',
      [7, 41, 7, 8],
      {
        targets: [
          target('A', `sum by (model) (${inc(TOK_ALL)}) / 1e6`, { legendFormat: '{{model}}' }),
        ],
        fieldConfig: {
          defaults: { unit: 'none', decimals: 2, color: { mode: 'palette-classic' } },
          overrides: modelColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
    table(
      'Share of spend vs share of tokens',
      'Each model share of dollars next to its share of tokens, with its spend. The gap is the price of judgement: good is a dear model with a small token share doing only the work that needs it.',
      [14, 41, 10, 8],
      [
        tableTarget('A', `sum by (model) (${inc(COST)}) / scalar(sum(${inc(COST)}))`),
        tableTarget('B', `sum by (model) (${inc(TOK_ALL)}) / scalar(sum(${inc(TOK_ALL)}))`),
        tableTarget('C', `sum by (model) (${inc(COST)})`),
      ],
      {
        model: 'Model',
        'Value #A': 'Share of spend',
        'Value #B': 'Share of tokens',
        'Value #C': 'Spend',
      },
      {
        sortBy: [{ displayName: 'Spend', desc: true }],
        overrides: [
          usd('Spend'),
          unitOverride('byName', 'Share of spend', 'percentunit', 0),
          unitOverride('byName', 'Share of tokens', 'percentunit', 0),
        ],
      },
    ),
    panel(
      'timeseries',
      'Fable spend vs cap over time',
      `Running total of Fable spend for the whole project against its cap of ${fableCap} dollars. Good is a line that stays well below the dashed cap line until the end of the build.`,
      [0, 49, 24, 8],
      {
        targets: [
          rangeTarget(
            'A',
            `(sum(${inc(fableSel, ALL)}) - (sum(increase(${fableSel}[${ALL}] @ ${started[0]?.start ?? 0})) or vector(0))) or vector(0)`,
            { legendFormat: 'Fable spend' },
          ),
          rangeTarget('B', `vector(${fableCap})`, { legendFormat: 'Cap' }),
        ],
        fieldConfig: {
          defaults: { ...money, color: { mode: 'fixed', fixedColor: MODEL_COLOURS.fable } },
          overrides: [
            {
              matcher: { id: 'byName', options: 'Cap' },
              properties: [
                { id: 'color', value: { mode: 'fixed', fixedColor: RED } },
                { id: 'custom.lineStyle', value: { fill: 'dash', dash: [10, 10] } },
                { id: 'custom.fillOpacity', value: 0 },
              ],
            },
          ],
        },
        options: { legend: { displayMode: 'list', placement: 'bottom' } },
      },
    ),
  );

  // ---- Cross-cuts ------------------------------------------------------------------------
  add(row('Cross-cuts', 57));
  add(
    matrix(
      'Agent by model',
      'Dollars for every agent on every model. Good is each agent on the model its agent file names; a cell on a dearer model than expected means an agent is running off-plan.',
      [0, 58, 12, 9],
      orch(`sum by (agent_name, model) (${inc(COST)})`),
      'agent_name',
      'model',
    ),
    matrix(
      'Agent by effort',
      'Dollars for every agent at every effort level. Good is high effort only where judgement matters; a heavy high-effort cell on a routine role is money to save.',
      [12, 58, 12, 9],
      orch(`sum by (agent_name, effort) (${inc(COST)})`),
      'agent_name',
      'effort',
    ),
    matrix(
      'Phase by agent',
      'Dollars by agent in each phase, so you can see who dominated which phase. Good is the lead agents named in the build plan carrying each phase.',
      [0, 67, 12, 9],
      orch(perPhase(started, (p) => phaseSpend(p, COST, ' by (agent_name)'))),
      'agent_name',
      'phase',
    ),
    matrix(
      'Model by phase',
      'Dollars by model in each phase. Good is design-heavy phases leaning on Fable and Opus and build phases on Sonnet; the reverse is worth a look.',
      [12, 67, 12, 9],
      perPhase(started, (p) => phaseSpend(p, COST, ' by (model)')),
      'model',
      'phase',
    ),
    panel(
      'table',
      'Agent by day',
      'A calendar of where the money went: dollars per agent for each day in the range. Good is an even spread; a dark cell is a day one agent spent far more than usual.',
      [0, 76, 24, 9],
      {
        targets: [
          rangeTarget('A', orch(`sum by (agent_name) (${inc(COST, '1d')})`), {
            format: 'time_series',
            legendFormat: '{{agent_name}}',
            interval: '1d',
          }),
        ],
        transformations: [
          { id: 'seriesToRows', options: {} },
          {
            id: 'convertFieldType',
            options: {
              conversions: [
                { targetField: 'Time', destinationType: 'string', dateFormat: 'DD/MM' },
              ],
            },
          },
          {
            id: 'groupingToMatrix',
            options: { rowField: 'Metric', columnField: 'Time', valueField: 'Value' },
          },
        ],
        fieldConfig: {
          defaults: {
            ...money,
            color: { mode: 'continuous-blues' },
            custom: { align: 'right', cellOptions: { type: 'color-background', mode: 'gradient' } },
            mappings: [],
          },
          overrides: [],
        },
        options: { showHeader: true, cellHeight: 'sm' },
      },
    ),
  );

  // ---- Session explorer ------------------------------------------------------------------
  add(row('Session explorer', 85));
  const sessionKeys = 'session_id, agent_name, model, effort';
  const top20 = `topk(20, sum by (${sessionKeys}) (${inc(COST)}))`;
  const inTop = (e) => `${e} and on(${sessionKeys}) ${top20}`;
  add(
    table(
      'Top 20 sessions',
      'The twenty most expensive sessions in the range with agent, model, effort, start time, duration, dollars and tokens in millions, so any spike traces to the exact run. Good is a short list where no single session dominates.' +
        UK_NOTE,
      [0, 86, 24, 11],
      [
        tableTarget('A', orch(top20)),
        tableTarget(
          'B',
          orch(
            inTop(
              `min by (${sessionKeys}) (min_over_time(timestamp(${COST})[$__range:1m])) * 1000`,
            ),
          ),
        ),
        tableTarget(
          'C',
          orch(
            inTop(
              `max by (${sessionKeys}) (max_over_time(timestamp(${COST})[$__range:1m])) * 1000`,
            ),
          ),
        ),
        tableTarget('D', orch(inTop(`sum by (${sessionKeys}) (${inc(TOK_ALL)}) / 1e6`))),
      ],
      {
        agent_name: 'Agent',
        model: 'Model',
        effort: 'Effort',
        'Value #B': 'Start',
        Duration: 'Duration',
        'Value #A': 'Dollars',
        'Value #D': 'Tokens',
      },
      {
        hide: ['session_id', 'Value #C'],
        extra: [
          {
            id: 'calculateField',
            options: {
              mode: 'binary',
              alias: 'Duration',
              binary: { left: 'Value #C', operator: '-', right: 'Value #B' },
              replaceFields: false,
            },
          },
        ],
        limit: 20,
        sortBy: [{ displayName: 'Dollars', desc: true }],
        overrides: [
          usd('Dollars'),
          unitOverride('byName', 'Start', UK_DATE),
          unitOverride('byName', 'Duration', 'dtdurationms'),
          unitOverride('byName', 'Tokens', 'none', 2),
        ],
      },
    ),
  );

  // ---- Efficiency ------------------------------------------------------------------------
  add(row('Efficiency', 97));
  add(
    panel(
      'bargauge',
      'Cache-read share by agent',
      'Share of each agent input tokens served from the prompt cache. Good is high (above about 80%). A falling share is a bad sign: it means prompts are being rebuilt instead of reused, which costs money.',
      [0, 98, 8, 8],
      {
        targets: [
          target(
            'A',
            orch(
              `sum by (agent_name) (${inc(TOK('cacheRead'))}) / sum by (agent_name) (${inc(TOK_IN)})`,
            ),
            { legendFormat: '{{agent_name}}' },
          ),
        ],
        fieldConfig: {
          defaults: { unit: 'percentunit', decimals: 0, min: 0, max: 1, mappings: [NAN_MAPPING] },
          overrides: agentColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
    table(
      'Output tokens per dollar by model',
      'How many output tokens each dollar buys on each model, next to what the model cost. Good is a high number for the work done. A low number means the model is expensive for what it produces, a poor trade on routine work.',
      [8, 98, 8, 8],
      [
        tableTarget('A', `sum by (model) (${inc(TOK('output'))}) / sum by (model) (${inc(COST)})`),
        tableTarget('B', `sum by (model) (${inc(COST)})`),
      ],
      { model: 'Model', 'Value #A': 'Output tokens per dollar', 'Value #B': 'Spend' },
      {
        sortBy: [{ displayName: 'Spend', desc: true }],
        overrides: [usd('Spend'), unitOverride('byName', 'Output tokens per dollar', 'none', 0)],
      },
    ),
    stat(
      'Orchestrator share of spend',
      'Share of all spend that came from the main session (the orchestrator and its helper calls) rather than named agents. Good is a low share, because the work is done by the agents. A rising share means the main session is doing work itself.',
      [16, 98, 8, 8],
      [
        target('A', `sum(increase(${ORCH_COST}[$__range])) / ${spent}`, { legendFormat: 'Share' }),
        target('B', `sum(increase(${ORCH_COST}[$__range]))`, {
          legendFormat: 'Orchestrator spend',
        }),
      ],
      {
        defaults: { unit: 'percentunit', decimals: 0 },
        options: { textMode: 'value_and_name' },
        overrides: [usd('Orchestrator spend')],
      },
    ),
    panel(
      'bargauge',
      'Dollars per pull request by agent',
      'Dollars spent for each pull request an agent opened. Good is a low, steady figure. A high one is a bad sign: the agent spends a lot per delivered change. Pull requests are credited only where Claude Code names the agent, so most rows may read n/a.',
      [0, 106, 12, 8],
      {
        targets: [
          target(
            'A',
            perUnit(`sum by (agent_name) (${inc(COST)})`, `sum by (agent_name) (${inc(PRS)})`),
            { legendFormat: '{{agent_name}}' },
          ),
        ],
        fieldConfig: {
          defaults: { ...money, mappings: [NAN_MAPPING] },
          overrides: agentColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
    panel(
      'bargauge',
      'Dollars per commit by agent',
      'Dollars spent for each commit an agent made. Good is a low, steady figure. A high one means a bad ratio of money to delivered change. Commits are credited only where Claude Code names the agent, so many rows may read n/a.',
      [12, 106, 12, 8],
      {
        targets: [
          target(
            'A',
            perUnit(`sum by (agent_name) (${inc(COST)})`, `sum by (agent_name) (${inc(COMMITS)})`),
            { legendFormat: '{{agent_name}}' },
          ),
        ],
        fieldConfig: {
          defaults: { ...money, mappings: [NAN_MAPPING] },
          overrides: agentColours(),
        },
        options: {
          orientation: 'horizontal',
          displayMode: 'gradient',
          reduceOptions: { calcs: ['lastNotNull'] },
        },
      },
    ),
  );

  // ---- Trust: reconciliation and exporter health ------------------------------------------
  add(row('Trust: reconciliation and telemetry health', 114));
  const reconNote =
    'These three totals must match to the cent. Good is all three equal, and equal to the budget gate own query for the same window.';
  add(
    stat(
      'Reconciliation: phase total',
      `Total spend in the range straight from the cost counter, the number the budget gate trusts. ${reconNote}`,
      [0, 115, 6, 4],
      [target('A', spent, { legendFormat: 'Phase total' })],
    ),
    stat(
      'Reconciliation: agent breakdown total',
      `Sum of the per-agent breakdown. ${reconNote} A difference means an agent row is missing.`,
      [6, 115, 6, 4],
      [
        target('A', orch(`sum(${orch(`sum by (agent_name) (${inc(COST)})`)})`), {
          legendFormat: 'Agents total',
        }),
      ],
    ),
    stat(
      'Reconciliation: model breakdown total',
      `Sum of the per-model breakdown. ${reconNote} A difference means a model row is missing.`,
      [12, 115, 6, 4],
      [target('A', `sum(sum by (model) (${inc(COST)}))`, { legendFormat: 'Models total' })],
    ),
    stat(
      'Telemetry health',
      'Whether the Claude Code exporter is being scraped, and when it last reported. Good is "Reporting" with a recent time. "Not reporting" means every number on this page may be stale, so check that a Claude Code session is open.' +
        UK_NOTE,
      [18, 115, 6, 4],
      [
        target('A', 'max(up{job="claude-code"}) or vector(0)', { legendFormat: 'Exporter' }),
        target(
          'B',
          'max(max_over_time(timestamp(claude_code_session_count_total)[7d:1m])) * 1000',
          { legendFormat: 'Last sample' },
        ),
      ],
      {
        defaults: {
          unit: 'none',
          decimals: 0,
          thresholds: {
            mode: 'absolute',
            steps: [
              { color: RED, value: null },
              { color: 'green', value: 1 },
            ],
          },
          mappings: [
            {
              type: 'value',
              options: {
                0: { text: 'Not reporting', color: RED, index: 0 },
                1: { text: 'Reporting', color: 'green', index: 1 },
              },
            },
          ],
        },
        overrides: [
          {
            matcher: { id: 'byName', options: 'Last sample' },
            properties: [
              { id: 'unit', value: UK_DATE },
              {
                id: 'thresholds',
                value: { mode: 'absolute', steps: [{ color: NEUTRAL, value: null }] },
              },
            ],
          },
        ],
        options: { textMode: 'value_and_name', colorMode: 'background' },
      },
    ),
  );

  // ---- Variables and links ---------------------------------------------------------------
  const custom = (name, label, entries, o = {}) => ({
    type: 'custom',
    name,
    label,
    query: entries
      .map(([text, value]) => (value === undefined ? text : `${text} : ${value}`))
      .join(', '),
    options: entries.map(([text, value], i) => ({
      text,
      value: value ?? text,
      selected: i === (o.selected ?? 0),
    })),
    current: {
      text: entries[o.selected ?? 0][0],
      value: entries[o.selected ?? 0][1] ?? entries[o.selected ?? 0][0],
    },
    ...o.rest,
  });
  const multiAll = {
    multi: true,
    includeAll: true,
    allValue: '.*',
    current: { text: ['All'], value: ['$__all'] },
  };
  const labelVar = (name, label, metricLabel) => ({
    type: 'query',
    name,
    label,
    datasource: DS,
    query: { query: `label_values(claude_code_cost_usage_total, ${metricLabel})`, refId: name },
    definition: `label_values(claude_code_cost_usage_total, ${metricLabel})`,
    refresh: 2,
    sort: 1,
    ...multiAll,
  });
  const agentEntries = Object.keys(AGENT_COLOURS).map((a) =>
    a === 'orchestrator' ? ['orchestrator', '^$'] : [a, a],
  );
  const curIndex = Math.max(
    0,
    phases.findIndex((p) => p.id === (cur?.id ?? 'P0')),
  );
  const phaseVar = custom(
    'phase',
    'Phase',
    phases.map((p) => [p.id, p.id]),
    {
      selected: curIndex,
      rest: { includeAll: true, allValue: '.*', multi: false },
    },
  );
  phaseVar.options = [{ text: 'All', value: '$__all', selected: false }, ...phaseVar.options];
  const agentVar = {
    ...custom('agent', 'Agent', agentEntries, { rest: { ...multiAll } }),
    options: [
      { text: 'All', value: '$__all', selected: true },
      ...agentEntries.map(([text, value]) => ({ text, value, selected: false })),
    ],
  };
  const compareVar = custom(
    'compare',
    'Compare to',
    [
      ['Off', '3650d'],
      ['1 day earlier', '1d'],
      ['7 days earlier', '7d'],
      ['30 days earlier', '30d'],
    ],
    { rest: {} },
  );

  const links = phases
    .filter((p) => p.start !== null)
    .map((p) => ({
      type: 'link',
      title: `${p.id} ${p.name}`,
      url: `/d/helpdesk-build-spend?from=${p.start * 1000}&to=${p.end === null ? 'now' : p.end * 1000}`,
      icon: 'calendar-alt',
      targetBlank: false,
      keepTime: false,
      includeVars: true,
      tooltip: `Show ${p.id} from its start to its end (or now)`,
    }));

  // The Phases table is full width, so everything from the agent layer down moves 8 rows lower.
  for (const p of panels)
    if (p.gridPos.y >= 19 && p.title !== 'Spend per phase by model') p.gridPos.y += 8;

  return {
    uid: 'helpdesk-build-spend',
    title: 'Build spend',
    description:
      'What the build has cost by phase, agent, model and effort, with a forecast (INFRA-05). API-equivalent USD from claude_code_cost_usage_total, the counter the budget gate reads; on a subscription it is a proxy for usage limits, not a bill. The agent called "orchestrator" is the main session. Generated by scripts/spend-dashboard/generate.mjs; do not edit by hand.',
    tags: ['helpdesk', 'build'],
    schemaVersion: 39,
    version: 1,
    editable: false,
    graphTooltip: 1,
    time: { from: cur?.startIso ?? 'now-7d', to: 'now' },
    refresh: '1m',
    timezone: 'browser',
    links,
    templating: {
      list: [
        phaseVar,
        labelVar('model', 'Model', 'model'),
        { ...labelVar('effort', 'Effort', 'effort') },
        agentVar,
        compareVar,
      ],
    },
    panels,
  };
}

/** Renders the dashboard as Prettier-formatted JSON, so the committed file also passes format:check. */
export async function render() {
  const json = JSON.stringify(buildDashboard(loadInputs()), null, 2);
  const config = (await prettier.resolveConfig(OUT)) ?? {};
  return prettier.format(json, { ...config, parser: 'json' });
}

async function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf('--file');
  const file = fileIdx >= 0 ? resolve(args[fileIdx + 1]) : OUT;
  const wanted = await render();
  if (args.includes('--check')) {
    let have = '';
    try {
      have = readFileSync(file, 'utf8');
    } catch {
      /* a missing file counts as drift */
    }
    if (have !== wanted) {
      console.error(
        `${file} differs from the generated dashboard. Run: node scripts/spend-dashboard/generate.mjs`,
      );
      process.exit(1);
    }
    console.log(`${file} matches docs/phase.json and .claude/budget.json`);
    return;
  }
  writeFileSync(file, wanted);
  console.log(`wrote ${file}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
