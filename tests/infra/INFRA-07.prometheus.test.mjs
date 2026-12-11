// INFRA-07 runtime tests (@integration): the budget warnings against a throwaway Prometheus holding synthetic
// spend (docs/stories/INFRA-07.md, criteria 1, 2, 3 and 5). Needs Docker (image prom/prometheus; set
// INFRA05_PROM_IMAGE to pin one). Run: pnpm test:infra-prometheus, or
// node --test tests/infra/INFRA-07.prometheus.test.mjs
// How it proves behaviour without trusting the generator's own output: the limits are set from what the
// budget gate's own query measures (spend / 0.79, / 0.81 ...), so a rule that used another window, another
// metric filter or a hard-coded number lands on the wrong side of the line. Every edit is made on a temp copy of
// .claude/budget.json and docs/phase.json, never the real files.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PHASE_AGE,
  STATUS_TITLES,
  STATUS_WORDS,
  discoverRules,
  evaluateAll,
  gateFableSpend,
  gatePhaseSpend,
  makeFixtureSandbox,
  startGrafanaFromCompose,
  startPrometheus,
  until,
} from './lib/budget-warnings.mjs';
import {
  ROOT,
  loadDashboard,
  mappedText,
  panelByTitle,
  resolveExpr,
} from './lib/spend-dashboard.mjs';

/** Spend, as the budget gate measures it, on a live exporter and on one that went quiet 30 minutes ago. */
let live;
let quiet;
let liveSpend;
let quietSpend;
const sandboxes = [];
/** Watch loops started by the tests; `after` kills any a failed test left running, or the run never ends. */
const watchers = [];

before(
  async () => {
    live = await startPrometheus({ endsAgo: 120 });
    quiet = await startPrometheus({ endsAgo: 1800 });
    liveSpend = {
      phase: await gatePhaseSpend(live.query),
      fable: await gateFableSpend(live.query),
    };
    quietSpend = {
      phase: await gatePhaseSpend(quiet.query),
      fable: await gateFableSpend(quiet.query),
    };
  },
  { timeout: 180_000 },
);

after(() => {
  live?.stop();
  quiet?.stop();
  for (const w of watchers) w.stop();
  for (const sb of sandboxes) sb.cleanup();
});

/**
 * A fixture sandbox whose phase budget and Fable cap make the measured spend sit at the given percentages
 * (`phase` and `fable`, of 100), with the generator already run once. Cleaned up in `after`.
 */
function sandboxAt(spend, { phase, fable }) {
  const sb = makeFixtureSandbox({
    phaseBudget: Number((spend.phase / (phase / 100)).toFixed(4)),
    fableCap: Number((spend.fable / (fable / 100)).toFixed(4)),
  });
  sandboxes.push(sb);
  sb.generate();
  return sb;
}

/** What each rule shows for the sandbox right now, e.g. `{ 'phase:80': 'firing', ... }`. */
const states = (sb, prom) => evaluateAll(sb.root, prom.query);

describe('@INFRA-07 Alert rules fire at 80% and 100% of the phase budget and of the Fable cap (@integration)', () => {
  test('@INFRA-07 the fixture itself is sane: phase spend counts every model since the phase start, Fable spend counts one model over 120 days', () => {
    assert.ok(liveSpend.phase > 50, `phase spend ${liveSpend.phase}`);
    assert.ok(liveSpend.fable > 50, `Fable spend ${liveSpend.fable}`);
    assert.ok(
      liveSpend.fable > liveSpend.phase * 0.4 && liveSpend.fable < liveSpend.phase * 1.2,
      'the two figures must differ in window and in model so a wrong query cannot pass',
    );
  });

  // Outline: scope x used level. Each row checks both rules of the scope and that the other scope stays quiet.
  const OTHER_SCOPE_USED = 25;
  for (const scope of ['phase', 'fable']) {
    for (const [used, fires80, fires100] of [
      [79, false, false],
      [81, true, false],
      [99, true, false],
      [101, true, true],
    ]) {
      test(`@INFRA-07 ${scope} spend at ${used}% of its limit: 80% rule ${fires80 ? 'fires' : 'stays quiet'}, 100% rule ${fires100 ? 'fires' : 'stays quiet'}, the other scope stays quiet`, async () => {
        const other = scope === 'phase' ? 'fable' : 'phase';
        const sb = sandboxAt(liveSpend, { [scope]: used, [other]: OTHER_SCOPE_USED });
        const got = await states(sb, live);
        assert.deepEqual(got, {
          [`${scope}:80`]: fires80 ? 'firing' : 'normal',
          [`${scope}:100`]: fires100 ? 'firing' : 'normal',
          [`${other}:80`]: 'normal',
          [`${other}:100`]: 'normal',
        });
      });
    }
  }
});

describe('@INFRA-07 The thresholds come from budget.json and the phase from phase.json, with no restart (@integration)', () => {
  /** Starts the generator's own watch loop (the one the compose service runs) and waits until the rules exist. */
  async function watching(sb) {
    const w = sb.startWatch();
    watchers.push(w);
    await until(
      () => discoverRules(sb.root).rules.length >= 4,
      'the watch loop to write the four alert rules',
    );
    return w;
  }

  test('@INFRA-07 lowering the phase budget in budget.json while the loop runs makes the 80% warning fire', async () => {
    const sb = sandboxAt(liveSpend, { phase: 50, fable: 25 });
    const w = await watching(sb);
    try {
      assert.equal((await states(sb, live))['phase:80'], 'normal');
      sb.editJson('.claude/budget.json', (b) => {
        b.phases.P0.budget_usd = Number((liveSpend.phase / 0.81).toFixed(4));
      });
      await until(
        async () => (await states(sb, live))['phase:80'] === 'firing',
        'the 80% phase rule to follow the new budget',
      );
    } finally {
      w.stop();
    }
  });

  test('@INFRA-07 lowering fable_cap_usd in budget.json while the loop runs makes the Fable 80% warning fire', async () => {
    const sb = sandboxAt(liveSpend, { phase: 25, fable: 50 });
    const w = await watching(sb);
    try {
      assert.equal((await states(sb, live))['fable:80'], 'normal');
      sb.editJson('.claude/budget.json', (b) => {
        b.fable_cap_usd = Number((liveSpend.fable / 0.81).toFixed(4));
      });
      await until(
        async () => (await states(sb, live))['fable:80'] === 'firing',
        'the 80% Fable rule to follow the new cap',
      );
    } finally {
      w.stop();
    }
  });

  test('@INFRA-07 moving current_phase to P1 in phase.json switches the threshold to the P1 budget and the P1 start', async () => {
    const sb = sandboxAt(liveSpend, { phase: 50, fable: 25 });
    const w = await watching(sb);
    try {
      assert.equal((await states(sb, live))['phase:80'], 'normal');
      sb.editJson('.claude/budget.json', (b) => {
        b.phases.P1.budget_usd = Number((liveSpend.phase / 0.85).toFixed(4));
      });
      sb.editJson('docs/phase.json', (p) => {
        p.current_phase = 'P1';
        // One minute after the P0 start: the window shrinks 0.8%, so 85% of the budget stays well over 80%.
        p.started_at.P1 = new Date(Date.parse(sb.startIso) + 60_000)
          .toISOString()
          .replace(/\.\d+Z$/, 'Z');
      });
      await until(
        async () => (await states(sb, live))['phase:80'] === 'firing',
        'the phase rule to switch to the P1 budget',
      );
    } finally {
      w.stop();
    }
  });
});

describe('@INFRA-07 The status row shows the right words and the dollar figures (@integration)', () => {
  const ALL_WORDS = Object.values(STATUS_WORDS);

  /** Evaluates each visible target of a status panel on `prom`; returns `[{ refId, value }]`. */
  async function readPanel(sb, scope, window) {
    const dash = sb.dashboard();
    const panel = panelByTitle(dash, STATUS_TITLES[scope]);
    const out = [];
    for (const t of (panel.targets ?? []).filter((x) => x.expr && x.hide !== true)) {
      const vec = await live.query(resolveExpr(String(t.expr), dash, window));
      out.push({ refId: t.refId, value: vec.length ? vec[0] : Number.NaN });
    }
    return { panel, values: out };
  }

  for (const scope of ['phase', 'fable']) {
    for (const [used, words] of [
      [50, STATUS_WORDS.within],
      [90, STATUS_WORDS.warning],
      [105, STATUS_WORDS.stopped],
    ]) {
      test(`@INFRA-07 ${scope} at ${used}% of its limit: the row says "${words}" and shows the spend and the limit in dollars`, async () => {
        const sb = sandboxAt(liveSpend, { phase: 25, fable: 25, [scope]: used });
        const spend = liveSpend[scope];
        const limit = Number((spend / (used / 100)).toFixed(4));
        const { panel, values } = await readPanel(
          sb,
          scope,
          scope === 'phase' ? PHASE_AGE : 120 * 86400,
        );
        const mappings = panel.fieldConfig?.defaults?.mappings ?? [];
        const texts = values.map((v) => mappedText(mappings, v.value)).filter(Boolean);
        assert.ok(
          texts.includes(words),
          `expected "${words}", the panel's values ${JSON.stringify(values)} map to ${JSON.stringify(texts)}`,
        );
        const wrong = texts.filter((x) => ALL_WORDS.includes(x) && x !== words);
        assert.deepEqual(wrong, [], 'a value maps to a different status word');
        assert.ok(
          values.some((v) => Math.abs(v.value - spend) / spend < 0.01),
          `no visible query returns the spend (${spend}); values ${JSON.stringify(values)}`,
        );
        assert.ok(
          values.some((v) => Math.abs(v.value - limit) < 0.01),
          `no visible query returns the limit (${limit}); values ${JSON.stringify(values)}`,
        );
      });
    }
  }
});

describe('@INFRA-07 A fired alert stays in the alert list until the spend is back under the threshold or the budget is raised (@integration)', () => {
  test('@INFRA-07 a quiet exporter (no sample for 30 minutes) does not clear a fired alert: 85% of both limits still fires the 80% rules', async () => {
    const sb = sandboxAt(quietSpend, { phase: 85, fable: 85 });
    assert.deepEqual(await states(sb, quiet), {
      'phase:80': 'firing',
      'phase:100': 'normal',
      'fable:80': 'firing',
      'fable:100': 'normal',
    });
  });

  test('@INFRA-07 raising the budget below 100% clears the 100% alert and keeps the 80% alert; raising it further clears both', async () => {
    const sb = sandboxAt(liveSpend, { phase: 101, fable: 25 });
    assert.equal((await states(sb, live))['phase:100'], 'firing');
    sb.editJson('.claude/budget.json', (b) => {
      b.phases.P0.budget_usd = Number((liveSpend.phase / 0.9).toFixed(4));
    });
    sb.generate();
    const mid = await states(sb, live);
    assert.equal(mid['phase:100'], 'normal', 'the 100% alert must clear when the budget is raised');
    assert.equal(mid['phase:80'], 'firing', 'the 80% alert stays while spend is still over 80%');
    sb.editJson('.claude/budget.json', (b) => {
      b.phases.P0.budget_usd = Number((liveSpend.phase / 0.5).toFixed(4));
    });
    sb.generate();
    const low = await states(sb, live);
    assert.equal(low['phase:80'], 'normal', 'the 80% alert clears once spend is under 80% again');
    assert.equal(low['phase:100'], 'normal');
  });

  test('@INFRA-07 a new phase starts with almost no spend: the phase alerts clear, the Fable alert (project-wide) stays', async () => {
    const sb = sandboxAt(liveSpend, { phase: 101, fable: 81 });
    assert.equal((await states(sb, live))['phase:100'], 'firing');
    sb.editJson('docs/phase.json', (p) => {
      p.current_phase = 'P1';
      p.started_at.P1 = new Date(Date.now() - 30_000).toISOString().replace(/\.\d+Z$/, 'Z');
    });
    sb.generate();
    const got = await states(sb, live);
    assert.equal(got['phase:80'], 'normal');
    assert.equal(got['phase:100'], 'normal');
    assert.equal(got['fable:80'], 'firing');
  });
});

describe('@INFRA-07 Opening Grafana lands on the "Build spend" dashboard (@integration)', () => {
  let grafana;
  before(
    async () => {
      // The real otel-lgtm service from docker-compose.yml, in a throwaway project (see the helper).
      grafana = await startGrafanaFromCompose(ROOT);
    },
    { timeout: 200_000 },
  );
  after(() => grafana?.stop());

  test('@INFRA-07 the home page of Grafana (what http://localhost:3001 opens, signed out) is the "Build spend" dashboard', async () => {
    // What a signed-out browser does: ask for the home page and follow the redirect Grafana answers with.
    const res = await fetch(`${grafana.base}/api/dashboards/home`);
    assert.equal(res.status, 200, 'a signed-out visitor must be able to ask for the home page');
    const { redirectUri } = await res.json();
    const target = /^\/d\/([^/]+)\/([^/?]+)/.exec(redirectUri ?? '');
    assert.ok(
      target,
      `Grafana's home is not a dashboard: it answered ${JSON.stringify(redirectUri)}`,
    );
    assert.equal(
      target[2],
      'build-spend',
      `the home page redirects to ${redirectUri}, not to "Build spend"`,
    );
    // The page behind that address is built in memory from the path setting and a signed-out Viewer may not
    // read it through the API (403), so read it as admin and compare it with the generated dashboard.
    const auth = `Basic ${Buffer.from(`admin:${grafana.adminPassword}`).toString('base64')}`;
    const home = await fetch(`${grafana.base}/api/dashboards/uid/${target[1]}`, {
      headers: { authorization: auth },
    });
    assert.equal(home.status, 200, `the dashboard behind ${redirectUri} could not be read`);
    const { dashboard } = await home.json();
    assert.equal(dashboard?.title, 'Build spend');
    const titles = (d) => (d.panels ?? []).map((p) => p.title).sort();
    assert.deepEqual(
      titles(dashboard),
      titles(loadDashboard()),
      'the home dashboard is not the generated "Build spend" dashboard',
    );
  });
});
