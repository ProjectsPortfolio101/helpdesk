// INFRA-07 static tests (@unit): the provisioned alert rules, the status row of the "Build spend" dashboard
// and Grafana's home page, read from files only (docs/stories/INFRA-07.md, criteria 1, 3, 4 and 5).
// Needs no Docker. Run: pnpm test:infra-static (it regenerates the dashboard first), or
// node --test tests/infra/INFRA-07.static.test.mjs
// The runtime side (thresholds firing and clearing against a seeded Prometheus) is INFRA-07.prometheus.test.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  RULE_KINDS,
  STATUS_TITLES,
  STATUS_WORDS,
  classify,
  discoverRules,
  filesUnder,
  ruleFor,
} from './lib/budget-warnings.mjs';
import {
  DASHBOARD_PATH,
  FORBIDDEN_LABELS,
  ROOT,
  loadDashboard,
  panelByTitle,
  panelsOf,
} from './lib/spend-dashboard.mjs';

/** Rules found in the real repo (the generator has run before this file does). */
const found = () => discoverRules(ROOT);

/** The four rules, or a failure that names what is missing. */
const fourRules = () => RULE_KINDS.map((kind) => ({ kind, rule: ruleFor(found(), kind) }));

/** All text of a rule's queries, labels and annotations, for scanning. */
const ruleText = (rule) => JSON.stringify({ d: rule.data, l: rule.labels, a: rule.annotations });

/** Reads the width of a PNG from its IHDR header (bytes 16 to 19, big endian). */
const pngWidth = (file) => readFileSync(file).readUInt32BE(16);

describe('@INFRA-07 Alert rules fire at 80% and 100% of the phase budget and of the Fable cap (@unit)', () => {
  test('@INFRA-07 four Grafana alert rules exist: phase and Fable, each at 80% and at 100%', () => {
    const f = found();
    assert.deepEqual(
      f.yamlRuleFiles,
      [],
      'alert rules must be JSON provisioning files (the repo has no YAML parser)',
    );
    const kinds = f.rules.map((r) => classify(r.rule)).filter(Boolean);
    assert.equal(
      kinds.length,
      4,
      `expected 4 rules titled with Phase or Fable and 80% or 100%, found ${f.rules.length} rules under infra/: ` +
        f.rules.map((r) => JSON.stringify(r.rule.title)).join(', '),
    );
    fourRules(); // each kind exactly once
  });

  test('@INFRA-07 every rule has a unique uid, a folder, a condition that points at a query, and is not paused', () => {
    const f = found();
    const rules = fourRules();
    const uids = rules.map((r) => r.rule.uid);
    assert.equal(new Set(uids).size, 4, `rule uids must be unique and set: ${uids.join(', ')}`);
    for (const { rule } of rules) {
      assert.ok(
        rule.folderUID || f.rules.find((x) => x.rule === rule).group,
        `${rule.title}: no folder`,
      );
      assert.ok(
        rule.data.some((n) => n.refId === rule.condition),
        `${rule.title}: condition ${rule.condition} is not a node`,
      );
      assert.notEqual(rule.isPaused, true, `${rule.title}: paused rules never fire`);
    }
  });

  test('@INFRA-07 the rules read claude_code_cost_usage_total; Fable rules filter the Fable model over 120d, phase rules do not', () => {
    for (const { kind, rule } of fourRules()) {
      const text = ruleText(rule);
      assert.match(text, /claude_code_cost_usage_total/, `${rule.title}: not the spend metric`);
      if (kind.scope === 'fable') {
        assert.match(text, /claude-fable/, `${rule.title}: no Fable model filter`);
        assert.match(text, /120d/, `${rule.title}: the budget gate counts Fable spend over 120d`);
      } else {
        assert.doesNotMatch(text, /claude-fable/, `${rule.title}: the phase counts every model`);
        assert.doesNotMatch(
          text,
          /120d/,
          `${rule.title}: the phase window starts at the phase start`,
        );
      }
    }
  });

  test('@INFRA-07 a rule waits at most two minutes before it fires, so the warning is not late', () => {
    for (const { rule } of fourRules()) {
      const forSec = /^(\d+)(s|m)$/.exec(String(rule.for ?? '0s'));
      assert.ok(forSec, `${rule.title}: "for" must look like 0s or 2m, got ${rule.for}`);
      assert.ok(
        Number(forSec[1]) * (forSec[2] === 'm' ? 60 : 1) <= 120,
        `${rule.title}: "for" is ${rule.for}`,
      );
    }
  });

  test('@INFRA-07 alert text carries figures only: phase, dollars, percentage, and no identity or agent labels', () => {
    for (const { rule } of fourRules()) {
      const notes = { ...rule.annotations };
      const text = `${notes.summary ?? ''} ${notes.description ?? ''}`;
      assert.match(text, /\$/, `${rule.title}: the alert text shows no dollar figure`);
      assert.match(text, /%/, `${rule.title}: the alert text shows no percentage`);
      for (const label of [...FORBIDDEN_LABELS, 'session_id', 'agent_name', 'query_source']) {
        assert.ok(!ruleText(rule).includes(label), `${rule.title}: mentions ${label}`);
      }
    }
  });

  test('@INFRA-07 warnings stay inside Grafana: no email, chat or webhook contact point is provisioned', () => {
    fourRules(); // fails first while there are no rules at all
    const outside =
      /["']?type["']?\s*:\s*["']?(email|slack|webhook|pagerduty|opsgenie|telegram|discord|teams|victorops|pushover|googlechat|sns|kafka|alertmanager)\b/i;
    const hits = filesUnder(join(ROOT, 'infra'))
      .filter((f) => /\.(json|ya?ml)$/.test(f) && !f.endsWith('build-spend.json'))
      .filter((f) => outside.test(readFileSync(f, 'utf8')));
    assert.deepEqual(hits, [], 'a provisioning file defines an outside contact point');
    for (const r of found().rules) {
      assert.equal(
        r.rule.notification_settings,
        undefined,
        `${r.rule.title}: routes to a named receiver`,
      );
    }
  });
});

describe('@INFRA-07 The status row at the top of the dashboard (@unit)', () => {
  const dash = () => loadDashboard();
  const statusPanels = () => [
    panelByTitle(dash(), STATUS_TITLES.phase),
    panelByTitle(dash(), STATUS_TITLES.fable),
  ];

  test('@INFRA-07 two status panels, "Phase budget status" and "Fable cap status", sit at the very top and fill the full width', () => {
    const d = dash();
    const [a, b] = statusPanels();
    const topY = Math.min(...panelsOf(d).map((p) => p.gridPos.y));
    assert.equal(a.gridPos.y, topY, 'phase status is not at the top');
    assert.equal(b.gridPos.y, topY, 'Fable status is not at the top');
    const atTop = (d.panels ?? []).filter((p) => p.gridPos.y === topY);
    assert.equal(
      atTop.length,
      2,
      `only the two status panels may share the top line, found: ${atTop.map((p) => p.title)}`,
    );
    const [left, right] = [a, b].sort((x, y) => x.gridPos.x - y.gridPos.x);
    assert.equal(left.gridPos.x, 0);
    assert.equal(
      left.gridPos.x + left.gridPos.w,
      right.gridPos.x,
      'a gap or overlap between the two panels',
    );
    assert.equal(right.gridPos.x + right.gridPos.w, 24, 'the row does not reach the right edge');
  });

  test('@INFRA-07 each status panel maps its value to the exact words "Within budget", "Warning: 80% reached" and "Stopped: 100% reached", each with a colour', () => {
    for (const p of statusPanels()) {
      const mappings = p.fieldConfig?.defaults?.mappings ?? [];
      const results = mappings.flatMap((m) =>
        m.type === 'range' || m.type === 'value'
          ? m.type === 'range'
            ? [m.options.result]
            : Object.values(m.options)
          : [],
      );
      for (const words of Object.values(STATUS_WORDS)) {
        const hit = results.find((r) => r.text === words);
        assert.ok(hit, `${p.title}: no value mapping with the text "${words}"`);
        assert.ok(hit.color, `${p.title}: "${words}" has no colour; the row uses words and colour`);
      }
      assert.equal(
        new Set(results.map((r) => r.color)).size >= 3,
        true,
        `${p.title}: three states need three colours`,
      );
    }
  });

  test('@INFRA-07 the status panels show dollar figures: the query results and the unit are in USD, not hidden', () => {
    for (const p of statusPanels()) {
      const shown = (p.targets ?? []).filter((t) => t.expr && t.hide !== true);
      assert.ok(
        shown.length >= 2,
        `${p.title}: needs a visible spend query and a visible limit query, found ${shown.length}`,
      );
      assert.match(JSON.stringify(p), /currencyUSD|\$/, `${p.title}: no dollar unit or figure`);
    }
  });

  test('@INFRA-07 a screenshot of the status row at 1280 px is committed as infra/grafana/build-spend-status-1280px.png', () => {
    const file = join(ROOT, 'infra', 'grafana', 'build-spend-status-1280px.png');
    assert.ok(existsSync(file), `missing ${file}`);
    assert.equal(pngWidth(file), 1280, 'the screenshot must be 1280 px wide');
  });
});

describe('@INFRA-07 Opening Grafana lands on the "Build spend" dashboard (@unit)', () => {
  test('@INFRA-07 the otel-lgtm service sets GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH to the mounted build-spend.json', () => {
    const compose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');
    const block = /^ {2}otel-lgtm:\n([\s\S]*?)(?=^ {2}[\w-]+:\n)/m.exec(compose)?.[1] ?? '';
    const home = /GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH:\s*['"]?([^'"\n]+)['"]?/.exec(
      block,
    )?.[1];
    assert.ok(home, 'otel-lgtm has no GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH');
    const mounts = [...block.matchAll(/-\s*(\.\/[^:\s]+):(\/[^:\s]+)(?::ro)?/g)].map((m) => ({
      host: m[1],
      target: m[2],
    }));
    const mount = mounts.find((m) => home === m.target || home.startsWith(`${m.target}/`));
    assert.ok(mount, `${home} is not inside any mounted folder or file of otel-lgtm`);
    const hostFile = join(ROOT, mount.host, home.slice(mount.target.length));
    assert.equal(
      hostFile,
      DASHBOARD_PATH,
      'the home dashboard path does not resolve to build-spend.json',
    );
  });
});

describe('@INFRA-07 A fired alert stays in the alert list (@unit)', () => {
  test('@INFRA-07 missing data or a query error keeps the last state (or alerts); it never turns a fired alert back to OK', () => {
    for (const { rule } of fourRules()) {
      assert.ok(
        ['Alerting', 'KeepLast'].includes(rule.noDataState),
        `${rule.title}: noDataState is ${rule.noDataState}; a quiet exporter must not clear a fired alert`,
      );
      assert.ok(
        ['Alerting', 'KeepLast'].includes(rule.execErrState),
        `${rule.title}: execErrState is ${rule.execErrState}; a failed query must not clear a fired alert`,
      );
    }
  });
});
