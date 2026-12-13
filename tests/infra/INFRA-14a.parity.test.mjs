// INFRA-14a parity tests (@unit): the PR policy check must agree with the merge gate and with CLAUDE.md
// (docs/stories/INFRA-14a.md, issue #262). Reads scripts/merge-gate.sh and CLAUDE.md from the working tree
// and fails if either changes without scripts/pr-policy.mjs and .github/pr-policy.json following. Why: a
// check that is looser than the gate would pass PRs the gate then refuses, and a security-path list that
// drifts from rule 5 would silently skip the security gate. The gate's own grep and bash run on the same
// bodies and heads, so the comparison is of behaviour, not only of strings.
// Needs node, bash and grep; no network. Run: node --test tests/infra/INFRA-14a.parity.test.mjs
// The interface under test is written in the header of INFRA-14a.policy.test.mjs.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');
const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
let scriptModule;
const loadScript = () => (scriptModule ??= import(pathToFileURL(SCRIPT).href));
const loadPolicy = () => JSON.parse(read('.github/pr-policy.json'));
const BODIES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14a', 'bodies');

/** The constants of scripts/merge-gate.sh, cut out of its text by the commands that use them. */
function gateConstants() {
  const gate = read('scripts/merge-gate.sh');
  const take = (re, what) => {
    const m = gate.match(re);
    assert.ok(
      m,
      `could not find ${what} in scripts/merge-gate.sh; if the gate changed, update this parser`,
    );
    return m[1];
  };
  return {
    // grep -Eio '<closing regex>' | head -1 ...
    closing: take(/grep -Eio '([^']+)'/, 'the closing-keyword grep'),
    // grep -q '| Scenario'
    scenario: take(/grep -q '([^']*Scenario[^']*)'/, 'the scenario-table grep'),
    // grep -Eq 'TODO|TBD'
    todo: take(/grep -Eq '([^']*TODO[^']*)'/, 'the TODO grep'),
    // [[ "$(j .headRefName)" =~ <pattern> ]]
    headTest: take(/=~ (\^\(story\|design\|adr\)\S+)\s*\]\]/, 'the head-branch test'),
    // sed -E 's#<pattern>.*#\2#'
    headSed: take(/sed -E 's#(\^\(story[^#]*?)\.\*#/, 'the ID-extracting sed'),
  };
}

/** The gate's closing regex as the script writes it: POSIX [[:space:]] becomes \s. */
const toJsRegexSource = (posix) => posix.replaceAll('[[:space:]]', '\\s');

/** What the gate's own grep does with a body: the first closing issue number and the two yes/no checks. */
function gateReads(body, g) {
  const grep = (args, input) => spawnSync('grep', args, { input, encoding: 'utf8' });
  const firstMatch = grep(['-Eio', g.closing], body).stdout.split('\n')[0];
  return {
    issue: firstMatch.match(/[0-9]+/)?.[0] ?? '',
    hasTable: grep(['-q', g.scenario], body).status === 0,
    hasTodo: grep(['-Eq', g.todo], body).status === 0,
  };
}

/** Whether the gate's bash test accepts a head, and the ID its sed would extract. */
function gateReadsHead(head, g) {
  const accepts =
    spawnSync('bash', ['-c', `[[ "$1" =~ ${g.headTest} ]]`, '_', head], { encoding: 'utf8' })
      .status === 0;
  const id = spawnSync('sed', ['-E', `s#${g.headSed}.*#\\2#`], {
    input: head,
    encoding: 'utf8',
  }).stdout.trim();
  return { accepts, id };
}

/** Expands one level of {a,b} in a glob, as CLAUDE.md writes packages/services/src/{chat,privacy}/**. */
function expandBraces(glob) {
  const m = glob.match(/^(.*)\{([^{}]+)\}(.*)$/);
  return m ? m[2].split(',').flatMap((alt) => expandBraces(`${m[1]}${alt}${m[3]}`)) : [glob];
}

describe('@INFRA-14a The script and the merge gate read a PR body the same way (@unit)', () => {
  test('@INFRA-14a the constants in the script equal the gate (closing regex, table text, TODO/TBD, head pattern)', async () => {
    const g = gateConstants();
    const script = await loadScript();
    assert.equal(script.CLOSE_KEYWORD_SOURCE, toJsRegexSource(g.closing));
    assert.equal(script.SCENARIO_TABLE_TEXT, g.scenario);
    assert.equal(script.TODO_SOURCE, g.todo);
    assert.equal(script.HEAD_SOURCE, g.headSed);
    // The gate's bash test is the same pattern without the capture group around the ID.
    assert.equal(
      script.HEAD_SOURCE.replace('([A-Z]+-[0-9]+[a-z]?)', '[A-Z]+-[0-9]+[a-z]?'),
      g.headTest,
    );
  });

  const inlineBodies = {
    'a keyword before the closing line': 'Resolves #9\n\nCloses #123\n\n| Scenario | Test |\n',
    'a keyword after the closing line': 'Closes #123\nfixes #5\n\n| Scenario | Test |\n',
    'TBD beside a valid closing line': 'Closes #123\n\n| Scenario | Test |\nTBD\n',
    'lowercase todo and tbd words (the gate is case-sensitive)':
      'Closes #123\n\n| Scenario | Test |\nA todo list and a tbd note\n',
    'no keyword at all': 'Nothing to see\n| Scenario | Test |\n',
    'a closing line with a trailing CR': 'Closes #123\r\n\r\n| Scenario | Test |\r\n',
  };
  const fixtureBodies = Object.fromEntries(
    readdirSync(BODIES)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [`fixture ${f}`, readFileSync(join(BODIES, f), 'utf8')]),
  );
  const corpus = { ...fixtureBodies, ...inlineBodies };

  for (const [label, text] of Object.entries(corpus)) {
    test(`@INFRA-14a on ${label} the script's body verdict agrees with the gate's grep`, async () => {
      const { checkPr } = await loadScript();
      const g = gateConstants();
      const read = gateReads(text, g);
      const result = checkPr({
        title: 'INFRA-99: Example',
        head: 'story/INFRA-99-example',
        body: text,
        policy: loadPolicy(),
      });
      const rules = result.violations.map((v) => v.rule);

      // The two plain checks must agree in both directions.
      assert.equal(rules.includes('missing-scenario-table'), !read.hasTable, 'scenario table');
      assert.equal(rules.includes('todo-marker'), read.hasTodo, 'TODO/TBD');

      // The closing line: when the script accepts the body, the gate must find the same issue first.
      const closingRules = rules.filter((r) => r === 'missing-closes' || r === 'closes-not-first');
      if (closingRules.length === 0) {
        assert.equal(
          read.issue,
          '123',
          'the gate would read a different issue than the closing line',
        );
      }
      // And when the gate itself finds no keyword at all, the script must not accept the body.
      if (read.issue === '')
        assert.ok(closingRules.length > 0, 'script accepts a body the gate refuses');
    });
  }

  const heads = [
    'story/INFRA-99-example',
    'story/INFRA-14a-pr-policy',
    'story/CHT-05a-message-ordering',
    'design/UX-04-board',
    'adr/ARCH-06-step-2',
    'story/infra-99-example',
    'story/INFRA-99',
    'story/INFRA99-example',
    'feature/INFRA-99-example',
    'fix/typo',
  ];
  for (const head of heads) {
    test(`@INFRA-14a head "${head}": the script and the gate agree on kind and on the ID the title needs`, async () => {
      const { checkPr } = await loadScript();
      const g = gateConstants();
      const gate = gateReadsHead(head, g);
      const withTitle = (title) =>
        checkPr({
          title,
          head,
          body: readFileSync(join(BODIES, 'complete.md'), 'utf8'),
          policy: loadPolicy(),
        });

      if (gate.accepts) {
        // The gate's own ID, with the gate's "<ID>:" prefix rule, must pass the script's title rules.
        assert.deepEqual(withTitle(`${gate.id}: Example`).violations, [], 'gate ID not accepted');
        // The same ID with its suffix letter dropped or added is a different story.
        const other = /[a-z]$/.test(gate.id) ? gate.id.slice(0, -1) : `${gate.id}a`;
        assert.deepEqual(
          withTitle(`${other}: Example`).violations.map((v) => v.rule),
          ['title-id-mismatch'],
        );
      } else {
        assert.ok(
          withTitle('Whatever: Example').violations.some((v) => v.rule === 'unknown-branch-kind'),
          `the gate refuses "${head}" but the script does not say unknown-branch-kind`,
        );
      }
    });
  }
});

describe('@INFRA-14a The policy file matches the documented lists (@unit)', () => {
  test('@INFRA-14a exemptPrefixes are exactly prd/, meta/, plan/, renovate/ and dependabot/', () => {
    const { exemptPrefixes } = loadPolicy();
    assert.deepEqual(
      [...exemptPrefixes].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
      ['dependabot/', 'meta/', 'plan/', 'prd/', 'renovate/'],
    );
    for (const prefix of exemptPrefixes)
      assert.ok(prefix.endsWith('/'), `"${prefix}" must end with a slash`);
  });

  test('@INFRA-14a securityPaths is a list of distinct non-empty globs', () => {
    const { securityPaths } = loadPolicy();
    assert.ok(Array.isArray(securityPaths) && securityPaths.length > 0);
    assert.ok(
      securityPaths.every((p) => typeof p === 'string' && p.length > 0 && !p.startsWith('/')),
    );
    assert.equal(new Set(securityPaths).size, securityPaths.length, 'duplicate globs');
  });

  test('@INFRA-14a every glob in CLAUDE.md rule 5 appears in securityPaths after brace expansion', () => {
    const rule5 = read('CLAUDE.md').match(/\n5\. \*\*Security review\*\*([\s\S]*?)\n6\. \*\*/)?.[1];
    assert.ok(
      rule5,
      'could not find rule 5 in CLAUDE.md; if its layout changed, update this parser',
    );
    const documented = [...rule5.matchAll(/`([^`]+)`/g)]
      .map((m) => m[1])
      .filter((token) => token.includes('/'))
      .flatMap(expandBraces);
    // Guard against a parser that finds nothing: rule 5 names these today (11 globs after expansion).
    assert.ok(
      documented.length >= 11,
      `parsed only ${documented.length} globs from rule 5: ${documented.join(',')}`,
    );
    for (const glob of [
      'packages/db/**/rls*',
      'packages/services/src/chat/**',
      'packages/services/src/privacy/**',
    ]) {
      assert.ok(documented.includes(glob), `parser lost ${glob}`);
    }
    const { securityPaths } = loadPolicy();
    const missing = documented.filter((glob) => !securityPaths.includes(glob));
    assert.deepEqual(
      missing,
      [],
      `rule 5 of CLAUDE.md lists globs that securityPaths lacks: ${missing.join(',')}`,
    );
  });

  test('@INFRA-14a securityPaths also holds the mapped globs for uploads, webhooks and privacy code', () => {
    // From the story's "Definitions and values": CODEOWNERS today plus the repo-structure map.
    const mapped = [
      'apps/api/src/routes/uploads/**',
      'apps/api/src/routes/webhooks/**',
      'apps/worker/src/jobs/webhooks/**',
      'packages/services/src/webhooks/**',
      'apps/api/src/routes/privacy/**',
      'apps/worker/src/jobs/privacy/**',
      'apps/worker/src/jobs/retention/**',
    ];
    const { securityPaths } = loadPolicy();
    const missing = mapped.filter((glob) => !securityPaths.includes(glob));
    assert.deepEqual(missing, [], `securityPaths lacks: ${missing.join(',')}`);
  });
});
