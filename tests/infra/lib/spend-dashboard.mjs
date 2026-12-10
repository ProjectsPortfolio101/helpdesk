// Shared helpers and the pinned contract for the INFRA-05 "Build spend: helpdesk" dashboard tests.
// Serves docs/stories/INFRA-05.md. The contract (file path, panel titles, column names, variable
// names) is what devops-engineer must build to; it is documented in the Test mapping of the story.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..', '..', '..');

/** The one provisioned dashboard file (replaces the old, thinner build-spend.json). */
export const DASHBOARD_PATH = join(ROOT, 'infra', 'grafana', 'dashboards', 'build-spend.json');
export const GENERATOR_PATH = join(ROOT, 'scripts', 'spend-dashboard', 'generate.mjs');

/** Metrics whose queries must honour the agent, model and effort filters. */
export const FILTERED_METRIC = /claude_code_(cost|token)_usage_total/;

/** Personal and account labels that must never appear anywhere in the dashboard JSON. */
export const FORBIDDEN_LABELS = [
  'user_email',
  'user_id',
  'user_account_id',
  'user_account_uuid',
  'organization_id',
];

/** The 12 agent files plus the orchestrator (an empty agent_name label). */
export const AGENTS = [
  'orchestrator',
  'architect',
  'backend-dev',
  'code-reviewer',
  'devops-engineer',
  'docs-writer',
  'frontend-dev',
  'realtime-dev',
  'security-reviewer',
  'test-engineer',
  'ai-engineer',
  'product-researcher',
  'product-designer',
];
export const MODELS = ['Fable', 'Opus', 'Sonnet', 'Haiku'];

/** Pinned panel titles. Panels are found by exact title (see story Test mapping). */
export const T = {
  headline: [
    'Phase spend vs budget',
    'Budget used (%)',
    'Budget left (USD)',
    'Spend today',
    'Spend last 7 days',
    'Dollars per active hour',
    'Forecast landing spend',
    'Budget runs out on',
    'Total project spend',
    'Fable spend vs cap',
  ],
  phases: 'Phases',
  agents: 'Agents',
  spendByModel: 'Spend by model',
  tokensByModel: 'Tokens by model',
  fableOverTime: 'Fable spend vs cap over time',
  dailyByAgent: 'Daily spend by agent',
  matrices: {
    'Agent by model': ['agent_name', 'model'],
    'Agent by effort': ['agent_name', 'effort'],
    'Phase by agent': ['agent_name'],
    'Model by phase': ['model'],
    'Agent by day': ['agent_name'],
  },
  sessions: 'Top 20 sessions',
  efficiency: [
    'Cache-read share by agent',
    'Output tokens per dollar by model',
    'Dollars per pull request (all agents)',
    'Dollars per commit (all agents)',
    'Orchestrator share of spend',
  ],
  /** Project-level ratios: total spend over total pull requests or commits, never per agent. */
  perPr: 'Dollars per pull request (all agents)',
  perCommit: 'Dollars per commit (all agents)',
  /** Titles the per-agent ratios had before fix round 1; they must no longer exist. */
  removedEfficiency: ['Dollars per pull request by agent', 'Dollars per commit by agent'],
  /** The two Fable cap panels. They are project-wide and ignore the agent, model and effort variables. */
  fable: 'Fable spend vs cap',
  recon: {
    phase: 'Reconciliation: phase total',
    agents: 'Reconciliation: agent breakdown total',
    models: 'Reconciliation: model breakdown total',
  },
  health: 'Telemetry health',
};

/** Pinned table column headers (matched case-insensitively against the panel's renamed fields). */
export const COLUMNS = {
  [T.phases]: [
    'Phase',
    'Start',
    'End',
    'Budget',
    'Spend',
    'Used (%)',
    'Left',
    'Forecast',
    'Verdict',
  ],
  [T.agents]: [
    'Agent',
    'Dollars',
    'Share',
    'Runs',
    'Average per run',
    'Median per run',
    'Most expensive run',
    'Tokens in (M)',
    'Tokens out (M)',
    'Cache-read share',
    'Active hours',
    'Dollars per pull request',
  ],
  [T.sessions]: ['Agent', 'Model', 'Effort', 'Start', 'Duration', 'Dollars', 'Tokens'],
};

/** Reads and parses the dashboard; throws a readable error when the file is missing. */
export function loadDashboard() {
  if (!existsSync(DASHBOARD_PATH)) {
    throw new Error(`dashboard file missing: ${DASHBOARD_PATH}`);
  }
  return JSON.parse(readFileSync(DASHBOARD_PATH, 'utf8'));
}

export const rawDashboard = () => readFileSync(DASHBOARD_PATH, 'utf8');

/** All panels, including those nested in collapsed rows. Row panels themselves are included. */
export function panelsOf(dashboard) {
  return (dashboard.panels ?? []).flatMap((p) => [p, ...(p.panels ?? [])]);
}

/** Panels that show data (rows excluded). */
export const dataPanels = (d) => panelsOf(d).filter((p) => p.type !== 'row');

/** Finds one panel by exact title; throws a message naming the missing title. */
export function panelByTitle(dashboard, title) {
  const hits = panelsOf(dashboard).filter((p) => p.title === title);
  if (hits.length !== 1) {
    throw new Error(`expected exactly one panel titled "${title}", found ${hits.length}`);
  }
  return hits[0];
}

/** Every PromQL expression of a panel (hidden targets included: they still run). */
export const exprsOf = (panel) => (panel.targets ?? []).map((t) => String(t.expr ?? ''));

/** Every expression in the dashboard, with the panel title for error messages. */
export function allExprs(dashboard) {
  return dataPanels(dashboard).flatMap((p) =>
    exprsOf(p)
      .filter(Boolean)
      .map((expr) => ({ title: p.title, expr })),
  );
}

/** Variable lookup by name. */
export const variableByName = (d, name) => (d.templating?.list ?? []).find((v) => v.name === name);

/** Field names a table panel shows: renames, display-name overrides and legend formats. */
export function columnNames(panel) {
  const names = new Set();
  for (const tr of panel.transformations ?? []) {
    for (const v of Object.values(tr.options?.renameByName ?? {}))
      names.add(String(v).toLowerCase());
  }
  for (const o of panel.fieldConfig?.overrides ?? []) {
    for (const prop of o.properties ?? []) {
      if (prop.id === 'displayName') names.add(String(prop.value).toLowerCase());
    }
  }
  for (const t of panel.targets ?? [])
    if (t.legendFormat) names.add(String(t.legendFormat).toLowerCase());
  return names;
}

/**
 * Replaces Grafana macros and dashboard variables in a PromQL expression so Prometheus can run it.
 * `window` is the phase window in seconds; `vars` overrides variable values (default: all, ".*").
 * Throws on any `$name` it cannot resolve, so a new macro shows up as a clear failure.
 */
export function resolveExpr(expr, dashboard, window, vars = {}) {
  const values = {
    agent: '.*',
    model: '.*',
    effort: '.*',
    phase: '.*',
    ...vars,
  };
  for (const v of dashboard.templating?.list ?? []) {
    if (!(v.name in values)) {
      values[v.name] = String(v.current?.value ?? v.options?.[0]?.value ?? '');
    }
  }
  const macros = {
    __range: `${window}s`,
    __range_s: String(window),
    __range_ms: String(window * 1000),
    __rate_interval: '5m',
    __interval: '1m',
    __interval_ms: '60000',
  };
  const out = expr.replace(/\$\{(\w+)(?::\w+)?\}|\$(\w+)/g, (m, a, b) => {
    const name = a ?? b;
    if (name in macros) return macros[name];
    if (name in values) return values[name];
    throw new Error(`unresolved variable or macro "${m}" in: ${expr}`);
  });
  return out;
}

/**
 * Resolves a Grafana value-mapping list for one number. Supports the types the dashboard uses
 * (`range`, `value`, `special` nan) and throws on any other, so a new type shows up as a clear failure.
 * Returns the mapped text, or undefined when no mapping matches.
 */
export function mappedText(mappings, value) {
  for (const m of mappings ?? []) {
    if (m.type === 'range') {
      if (value >= m.options.from && value <= m.options.to) return m.options.result.text;
    } else if (m.type === 'value') {
      const hit = m.options[String(value)];
      if (hit) return hit.text;
    } else if (m.type === 'special') {
      if (m.options.match === 'nan' && Number.isNaN(value)) return m.options.result.text;
    } else {
      throw new Error(`unsupported mapping type "${m.type}"`);
    }
  }
  return undefined;
}

/** The value mappings a table column (matched by display name) uses: its override first, then the defaults. */
export function columnMappings(panel, column) {
  const fromOverride = (panel.fieldConfig?.overrides ?? [])
    .filter((o) => o.matcher?.id === 'byName' && o.matcher.options === column)
    .flatMap((o) => (o.properties ?? []).filter((x) => x.id === 'mappings').map((x) => x.value));
  return [...fromOverride.flat(), ...(panel.fieldConfig?.defaults?.mappings ?? [])];
}

/** The refId of the table target that feeds a renamed column (`Value #X` renamed to `column`). */
export function refIdOfColumn(panel, column) {
  for (const tr of panel.transformations ?? []) {
    for (const [from, to] of Object.entries(tr.options?.renameByName ?? {})) {
      if (to === column && from.startsWith('Value #')) return from.slice('Value #'.length);
    }
  }
  throw new Error(`no column "${column}" on "${panel.title}"`);
}
