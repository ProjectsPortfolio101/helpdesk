// INFRA-14f static tests (@unit, @security): the "Checkable rules" about files rather than behaviour
// (docs/stories/INFRA-14f.md, issue #293): the pr-policy job of .github/workflows/pr-policy.yml (main's copy
// judges the PR, the exact head commit's names come from git, no token), the script header, and the wiring of
// the INFRA-14e and INFRA-14f tests into `pnpm verify`. Scenario 6 and the "exact commit" claim cannot be
// shown by a local test; the workflow text is checked here and the smokes show what GitHub runs.
// Needs node only: no YAML library (the repo has none), so the checker reads the indentation of the file, as
// INFRA-14a.static.test.mjs and INFRA-14e.static.test.mjs do. The checker is itself tested against a good and
// a bad sample in tests/infra/fixtures/INFRA-14f/workflows/ and against one-line mutations of the good one,
// so a checker that can never fail would fail here. Run: node --test tests/infra/INFRA-14f.static.test.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const PR_POLICY_YML = join(ROOT, '.github', 'workflows', 'pr-policy.yml');
const POLICY_JSON = join(ROOT, '.github', 'pr-policy.json');
const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const INFRA_TESTS = join(ROOT, 'tests', 'infra');
const FIXTURE_WORKFLOWS = join(INFRA_TESTS, 'fixtures', 'INFRA-14f', 'workflows');
const fixture = (name) => readFileSync(join(FIXTURE_WORKFLOWS, name), 'utf8');
const TOKEN_NAME = /GH_TOKEN|GITHUB_TOKEN|github\.token/;
const HEAD_SHA_EXPR = /^\$\{\{\s*github\.event\.pull_request\.head\.sha\s*\}\}$/;
const BASE_SHA_EXPR = /^\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}$/;
const HEAD_REF_PREFIX =
  /startsWith\(\s*github\.event\.pull_request\.head\.ref\s*,\s*'([^']+)'\s*\)/g;

// ---------------------------------------------------------------------------------------------------
// Indentation-based reader (same shapes as the 14a and 14e static tests: "key: value", "key:" + block).
// ---------------------------------------------------------------------------------------------------

/** Lines of a YAML text without comment-only or blank lines, each with its indentation. */
function readLines(text) {
  return text
    .split('\n')
    .map((raw, index) => ({ raw: raw.replace(/\r$/, ''), number: index + 1 }))
    .filter(({ raw }) => raw.trim() !== '' && !raw.trim().startsWith('#'))
    .map(({ raw, number }) => ({
      indent: raw.length - raw.trimStart().length,
      text: raw.trim(),
      number,
    }));
}

/** The lines nested under `key:` at the given indentation (first match), or null when absent. */
function childrenOf(lines, key, indent = 0) {
  const start = lines.findIndex((l) => l.indent === indent && new RegExp(`^${key}:`).test(l.text));
  if (start === -1) return null;
  const out = [];
  for (let i = start + 1; i < lines.length && lines[i].indent > indent; i++) out.push(lines[i]);
  return out;
}

/** The inline value after "key:" on its own line, or null. */
function inlineValue(lines, key, indent = 0) {
  const line = lines.find((l) => l.indent === indent && new RegExp(`^${key}:`).test(l.text));
  const value = line?.text.slice(key.length + 1).trim();
  return value ? value : null;
}

/** A permissions map as { name: level } from nested "a: read" lines, or null when there is none. */
function permissionsOf(lines, indent) {
  const children = childrenOf(lines, 'permissions', indent);
  if (children === null) return null;
  return Object.fromEntries(
    children.map((l) => {
      const [k, ...v] = l.text.split(':');
      return [k.trim(), v.join(':').trim()];
    }),
  );
}

/** The job ids under `jobs:` mapped to their lines. */
function jobsOf(lines) {
  const jobs = {};
  let current = null;
  for (const l of childrenOf(lines, 'jobs') ?? []) {
    if (l.indent === 2 && l.text.endsWith(':')) {
      current = l.text.slice(0, -1);
      jobs[current] = [];
    } else if (current) jobs[current].push(l);
  }
  return jobs;
}

/** The steps of one job as arrays of lines; the "- " of a step is stripped so its keys sit at indent 8. */
function stepsOf(jobLines) {
  const steps = [];
  for (const l of childrenOf(jobLines, 'steps', 4) ?? []) {
    if (l.indent === 6 && l.text.startsWith('- ')) {
      steps.push([{ ...l, indent: 8, text: l.text.slice(2).trim() }]);
    } else steps.at(-1)?.push(l);
  }
  return steps;
}

/** Compare function for `sort`: plain code-unit order, the same order the default sort uses. */
const byCodeUnit = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const unquote = (value) => (value ?? '').replace(/^['"]|['"]$/g, '');

/** The `run:` script of a step with its continuation lines joined ("\" + line feed), or "". */
function runText(step) {
  const index = step.findIndex((l) => l.indent === 8 && l.text.startsWith('run:'));
  if (index === -1) return '';
  const first = step[index].text.slice('run:'.length).trim();
  const body = [];
  for (let i = index + 1; i < step.length && step[i].indent > 8; i++) body.push(step[i].text);
  const text = /^[|>][-+]?$/.test(first) ? body.join('\n') : first;
  return text.replace(/\\\n\s*/g, ' ');
}

/** The `env:` map of a step as { KEY: value }. */
function envOf(step) {
  return Object.fromEntries(
    (childrenOf(step, 'env', 8) ?? [])
      .filter((l) => l.indent === 10)
      .map((l) => {
        const [k, ...v] = l.text.split(':');
        return [k.trim(), v.join(':').trim()];
      }),
  );
}

/** The `with:` value `key` of a step, or null. */
const withValue = (step, key) => inlineValue(childrenOf(step, 'with', 8) ?? [], key, 10);

/** Whether the shell text uses `$NAME` or `${NAME}`. */
const usesVariable = (text, name) => new RegExp(`\\$\\{?${name}\\}?(?![A-Za-z0-9_])`).test(text);

/**
 * Problems with the pr-policy job of one workflow text, against the rules of INFRA-14f. Empty means it
 * conforms. Rules: main's copy runs (every checkout is of the base commit without credentials) and nothing
 * from the head commit is run; no token, no gh call, permissions exactly contents: read; one listing step
 * takes the names from git for the exact head commit (fetch by SHA, compared, merge base, the three diff
 * flags, a file in $RUNNER_TEMP), safely (strict shell, SHAs through env:, no `${{ }}` in a run, no
 * swallowed failure); its `if:` holds exactly the policy's head prefixes; the check step gets
 * PR_CHANGED_NAMES_PATH and none of the two 14e names, and cannot be skipped.
 *
 * @param {string} text the workflow file's text.
 * @param {string[]} prefixes `docsOnlyExempt.headPrefixes` of .github/pr-policy.json.
 * @returns {string[]} one message per broken rule.
 */
function workflowProblems(text, prefixes) {
  const lines = readLines(text);
  const job = jobsOf(lines)['pr-policy'];
  if (!job) return ['no job with the id "pr-policy"'];
  const problems = [];
  const steps = stepsOf(job);
  const jobText = job.map((l) => l.text).join('\n');

  // Rule: main's copy judges the PR. Every checkout is of the base commit, with no credentials kept.
  const checkouts = steps.filter((st) =>
    (inlineValue(st, 'uses', 8) ?? '').startsWith('actions/checkout@'),
  );
  if (checkouts.length === 0) problems.push('the job has no actions/checkout step');
  for (const st of checkouts) {
    if (!BASE_SHA_EXPR.test(withValue(st, 'ref') ?? ''))
      problems.push(
        `line ${st[0].number}: every checkout must have ref: \${{ github.event.pull_request.base.sha }}, so main's script runs`,
      );
    if (withValue(st, 'persist-credentials') !== 'false')
      problems.push(`line ${st[0].number}: a checkout must set persist-credentials: false`);
  }
  const checkSteps = steps.filter((st) =>
    /\bnode\s+scripts\/pr-policy\.mjs\s+check\b/.test(runText(st)),
  );
  if (checkSteps.length !== 1)
    problems.push(
      `the job must have exactly one step that runs "node scripts/pr-policy.mjs check" (found ${checkSteps.length})`,
    );
  for (const st of steps) {
    const run = runText(st);
    if (checkSteps.includes(st)) continue;
    if (/\b(node|npm|pnpm|npx|yarn|python3?|bash|sh|source|eval)\b/.test(run))
      problems.push(
        `line ${st[0].number}: a step other than the check runs a program or script; nothing from the head commit may run`,
      );
  }
  for (const st of steps) {
    if (
      /\bgit\s+(checkout|switch|merge|pull|cherry-pick|worktree|restore|read-tree|archive|reset|apply|am|rebase|stash)(?![\w-])/.test(
        runText(st),
      )
    )
      problems.push(
        `line ${st[0].number}: a step puts the head commit's files into the working tree; git may only read its names`,
      );
    if (/\$\{\{/.test(runText(st)))
      problems.push(
        `line ${st[0].number}: a run: block holds \${{ }}; pass values through env: instead`,
      );
  }

  // Rule: no token anywhere in the job, and permissions are contents: read and nothing else.
  if (TOKEN_NAME.test(jobText))
    problems.push('the job holds a token (GH_TOKEN, GITHUB_TOKEN or github.token)');
  if (/secrets\./.test(jobText)) problems.push('the job reads a secret');
  if (steps.some((st) => /\bgh\s+\S/.test(runText(st)))) problems.push('the job calls gh');
  const perms = permissionsOf(job, 4);
  if (perms === null || JSON.stringify(perms) !== JSON.stringify({ contents: 'read' }))
    problems.push(
      `job pr-policy must declare permissions { contents: read } and nothing else, got ${JSON.stringify(perms)}`,
    );

  // Rule: the listing step takes the names from git for the exact head commit.
  const listing = steps.filter((st) => /\bgit\s+diff\b/.test(runText(st)));
  if (listing.length !== 1) {
    problems.push(
      `the job must have exactly one listing step (a run with git diff), found ${listing.length}`,
    );
    return problems;
  }
  const [list] = listing;
  const run = runText(list);
  const env = envOf(list);
  const headVar = Object.keys(env).find((k) => HEAD_SHA_EXPR.test(env[k]));
  const baseVar = Object.keys(env).find((k) => BASE_SHA_EXPR.test(env[k]));
  if (!headVar)
    problems.push('the listing step has no env: value ${{ github.event.pull_request.head.sha }}');
  if (!baseVar)
    problems.push('the listing step has no env: value ${{ github.event.pull_request.base.sha }}');
  const shell = unquote(inlineValue(list, 'shell', 8));
  const strict = run.split('\n').some((l) => /^set\s+-[a-z]*e[a-z]*o\s+pipefail\b/.test(l.trim()));
  if (shell !== 'bash' && !strict)
    problems.push('the listing step needs "shell: bash" or a "set -euo pipefail" line');
  if (
    list.some((l) => l.indent === 8 && l.text.startsWith('continue-on-error:')) ||
    /\|\|/.test(run)
  )
    problems.push(
      'the listing step can fail without turning the job red (continue-on-error or "||")',
    );
  const mentioning = (pattern) => run.split('\n').filter((l) => pattern.test(l));
  if (headVar) {
    if (!mentioning(/\bgit\s+fetch\b/).some((l) => usesVariable(l, headVar)))
      problems.push(
        'the listing step does not fetch the head commit by its SHA ($' + headVar + ')',
      );
    if (!/\bgit\s+rev-parse\b/.test(run))
      problems.push('the listing step does not read back the fetched commit with git rev-parse');
    if (
      !mentioning(/^(if\s+)?(\[\[?|test)\s/).some(
        (l) => usesVariable(l, headVar) && /(!=|==|=)/.test(l),
      )
    )
      problems.push('the listing step does not compare the fetched commit with the head SHA');
  }
  if (baseVar && !mentioning(/\bgit\s+merge-base\b/).some((l) => usesVariable(l, baseVar)))
    problems.push('the listing step does not start from the merge base of the base commit');
  const diffLine = mentioning(/\bgit\s+diff\b/)[0] ?? '';
  const tokens = diffLine.split(/\s+/);
  for (const flag of ['-z', '--name-only', '--no-renames'])
    if (!tokens.includes(flag)) problems.push(`the git diff line lacks ${flag}`);
  if (headVar && !usesVariable(diffLine, headVar))
    problems.push('the git diff line does not end at the head SHA variable');
  const output = /(?:^|\s)>\s*"?\$RUNNER_TEMP\/([A-Za-z0-9._-]+)"?\s*$/.exec(diffLine);
  if (!output) problems.push('the git diff line does not write to "$RUNNER_TEMP/<file>"');

  // Rule: the listing step runs only for the policy's docs-only head prefixes, and exactly those.
  const condition = inlineValue(list, 'if', 8) ?? '';
  const inCondition = [...condition.matchAll(HEAD_REF_PREFIX)].map((m) => m[1]);
  const leftover = condition.replace(HEAD_REF_PREFIX, '').replace(/\|\||[\s${}]/g, '');
  if (condition === '' || leftover !== '')
    problems.push(
      `the listing step's if: must be startsWith(github.event.pull_request.head.ref, '<prefix>') terms joined by ||, got "${condition}"`,
    );
  else if (
    JSON.stringify([...inCondition].sort(byCodeUnit)) !==
    JSON.stringify([...prefixes].sort(byCodeUnit))
  )
    problems.push(
      `the listing step's if: names the prefixes [${inCondition.join(',')}] but .github/pr-policy.json has [${prefixes.join(',')}]`,
    );

  // Rule: the check step gets the names path, not the two 14e names, and cannot be skipped.
  const [check] = checkSteps;
  if (check) {
    const names = /^\$\{\{\s*runner\.temp\s*\}\}\/([A-Za-z0-9._-]+)$/.exec(
      envOf(check).PR_CHANGED_NAMES_PATH ?? '',
    );
    if (!names)
      problems.push('the check step must set env PR_CHANGED_NAMES_PATH: ${{ runner.temp }}/<file>');
    else if (output && output[1] !== names[1])
      problems.push(
        `the listing step writes "$RUNNER_TEMP/${output[1]}" but PR_CHANGED_NAMES_PATH names "${names[1]}"`,
      );
    if (inlineValue(check, 'if', 8) !== null)
      problems.push('the check step has an if:, so it could be skipped');
    if (steps.indexOf(list) > steps.indexOf(check))
      problems.push('the listing step must run before the check step');
  }
  for (const old of ['PR_CHANGED_FILES_TOTAL', 'PR_CHANGED_ENTRIES_PATH'])
    if (jobText.includes(old)) problems.push(`the job still uses ${old}`);
  return problems;
}

/** The prefixes of .github/pr-policy.json that start a docs-only candidate head. */
const policyPrefixes = () =>
  JSON.parse(readFileSync(POLICY_JSON, 'utf8')).docsOnlyExempt.headPrefixes;

describe('@INFRA-14f The workflow checker accepts a good sample and reports every break in a bad one (@unit)', () => {
  const prefixes = ['docs/', 'design/'];

  test('@INFRA-14f the good sample has no problems', () => {
    assert.deepEqual(workflowProblems(fixture('good-pr-policy.yml'), prefixes), []);
  });

  test('@INFRA-14f the bad sample is reported for each rule it breaks', () => {
    const problems = workflowProblems(fixture('bad-pr-policy.yml'), prefixes).join('\n');
    for (const expected of [
      /every checkout must have ref/,
      /persist-credentials: false/,
      /the job holds a token/,
      /the job calls gh/,
      /must declare permissions \{ contents: read \} and nothing else/,
      /a run: block holds \$\{\{ \}\}/,
      /can fail without turning the job red/,
      /needs "shell: bash" or a "set -euo pipefail"/,
      /the git diff line lacks -z/,
      /the git diff line lacks --no-renames/,
      /if: must be startsWith/,
      /PR_CHANGED_NAMES_PATH/,
      /the check step has an if:/,
      /still uses PR_CHANGED_FILES_TOTAL/,
      /still uses PR_CHANGED_ENTRIES_PATH/,
    ]) {
      assert.match(problems, expected, `checker missed: ${expected}\nreported:\n${problems}`);
    }
  });

  /** One-line mutations of the good sample, each paired with the report it must cause. */
  const good = () => fixture('good-pr-policy.yml');
  const mutants = {
    'checkout of the PR head': [
      (g) =>
        g.replace(
          /(actions\/checkout@[^\n]*\n {8}with:\n {10}ref: )\$\{\{ github\.event\.pull_request\.base\.sha \}\}/,
          '$1${{ github.event.pull_request.head.sha }}',
        ),
      /every checkout must have ref/,
    ],
    'checkout without a ref': [
      (g) =>
        g.replace(
          / {10}ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n {10}persist-credentials: false\n(?= {6}- name: List)/,
          '          persist-credentials: false\n',
        ),
      /every checkout must have ref/,
    ],
    'credentials kept by the checkout': [
      (g) =>
        g.replace(
          /persist-credentials: false\n(?= {6}- name: List)/,
          'persist-credentials: true\n',
        ),
      /persist-credentials: false/,
    ],
    'a token on the listing step': [
      (g) =>
        g.replace(
          '          BASE_SHA:',
          '          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          BASE_SHA:',
        ),
      /the job holds a token/,
    ],
    'a token at job level': [
      (g) =>
        g.replace(
          '    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n    steps:',
          '    runs-on: ubuntu-latest\n    env:\n      GH_TOKEN: ${{ github.token }}\n    permissions:\n      contents: read\n    steps:',
        ),
      /the job holds a token/,
    ],
    'a gh call in the check step': [
      (g) =>
        g.replace(
          'run: node scripts/pr-policy.mjs check',
          'run: |\n          gh pr view 1\n          node scripts/pr-policy.mjs check',
        ),
      /the job calls gh/,
    ],
    'pull-requests: read on the job': [
      (g) =>
        g.replace(
          '    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c',
          '    permissions:\n      contents: read\n      pull-requests: read\n    steps:\n      - uses: actions/checkout@3d3c',
        ),
      /must declare permissions \{ contents: read \} and nothing else/,
    ],
    'no job permissions': [
      (g) =>
        g.replace(
          '    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c',
          '    steps:\n      - uses: actions/checkout@3d3c',
        ),
      /must declare permissions \{ contents: read \} and nothing else/,
    ],
    'the head SHA expanded inside the run block': [
      (g) =>
        g.replace(
          'git fetch --no-tags origin "$HEAD_SHA"',
          'git fetch --no-tags origin "${{ github.event.pull_request.head.sha }}"',
        ),
      /a run: block holds/,
    ],
    'head commit checked out by git': [
      (g) =>
        g.replace(
          '          merge_base=',
          '          git checkout "$HEAD_SHA"\n          merge_base=',
        ),
      /puts the head commit's files into the working tree/,
    ],
    'head script run in another step': [
      (g) =>
        g.replace(
          '          merge_base=',
          '          node scripts/pr-policy.mjs check\n          merge_base=',
        ),
      /exactly one step that runs "node scripts\/pr-policy\.mjs check"/,
    ],
    'strict shell removed': [
      (g) => g.replace('        shell: bash\n', '').replace('          set -euo pipefail\n', ''),
      /needs "shell: bash" or a "set -euo pipefail"/,
    ],
    'set -euo pipefail instead of shell: bash is accepted': [
      (g) => g.replace('        shell: bash\n', ''),
      null,
    ],
    'continue-on-error on the listing step': [
      (g) =>
        g.replace(
          '        shell: bash\n',
          '        shell: bash\n        continue-on-error: true\n',
        ),
      /can fail without turning the job red/,
    ],
    'failure swallowed with ||': [
      (g) => g.replace('names.bin"\n', 'names.bin" || true\n'),
      /can fail without turning the job red/,
    ],
    'fetch not by the head SHA': [
      (g) => g.replace('git fetch --no-tags origin "$HEAD_SHA"', 'git fetch --no-tags origin main'),
      /does not fetch the head commit by its SHA/,
    ],
    'fetched commit not read back': [
      (g) => g.replace('          test "$(git rev-parse FETCH_HEAD)" = "$HEAD_SHA"\n', ''),
      /does not read back the fetched commit/,
    ],
    'fetched commit not compared': [
      (g) =>
        g.replace(
          '          test "$(git rev-parse FETCH_HEAD)" = "$HEAD_SHA"\n',
          '          git rev-parse FETCH_HEAD\n',
        ),
      /does not compare the fetched commit with the head SHA/,
    ],
    'no merge base': [
      (g) =>
        g.replace(
          'merge_base="$(git merge-base "$BASE_SHA" "$HEAD_SHA")"',
          'merge_base="$BASE_SHA"',
        ),
      /does not start from the merge base/,
    ],
    'no -z': [(g) => g.replace('git diff -z --name-only', 'git diff --name-only'), /lacks -z/],
    'no --name-only': [(g) => g.replace(' --name-only', ''), /lacks --name-only/],
    'no --no-renames': [(g) => g.replace(' --no-renames', ''), /lacks --no-renames/],
    'diff not ending at the head SHA': [
      (g) => g.replace('"$merge_base" "$HEAD_SHA" >', '"$merge_base" HEAD >'),
      /does not end at the head SHA variable/,
    ],
    'diff not written to $RUNNER_TEMP': [
      (g) => g.replace('> "$RUNNER_TEMP/names.bin"', '> names.bin'),
      /does not write to "\$RUNNER_TEMP/,
    ],
    'the if: lacks the design/ prefix': [
      (g) => g.replace(" || startsWith(github.event.pull_request.head.ref, 'design/')", ''),
      /names the prefixes \[docs\/\] but .github\/pr-policy.json has \[docs\/,design\/\]/,
    ],
    'the if: has an extra prefix': [
      (g) =>
        g.replace(
          "'design/')",
          "'design/') || startsWith(github.event.pull_request.head.ref, 'adr/')",
        ),
      /names the prefixes/,
    ],
    'the if: is removed': [
      (g) => g.replace(/ {8}if: startsWith[^\n]*\n/, ''),
      /if: must be startsWith/,
    ],
    'the if: has another condition': [
      (g) => g.replace("'design/')\n", "'design/') && github.event.pull_request.draft == false\n"),
      /if: must be startsWith/,
    ],
    'the check step gets no names path': [
      (g) => g.replace(/ {10}PR_CHANGED_NAMES_PATH: .*\n/, ''),
      /PR_CHANGED_NAMES_PATH/,
    ],
    'the names path names another file': [
      (g) =>
        g.replace(
          'PR_CHANGED_NAMES_PATH: ${{ runner.temp }}/names.bin',
          'PR_CHANGED_NAMES_PATH: ${{ runner.temp }}/other.bin',
        ),
      /but PR_CHANGED_NAMES_PATH names "other\.bin"/,
    ],
    'an old variable is still passed': [
      (g) =>
        g.replace(
          '          PR_CHANGED_NAMES_PATH:',
          '          PR_CHANGED_FILES_TOTAL: ${{ github.event.pull_request.changed_files }}\n          PR_CHANGED_NAMES_PATH:',
        ),
      /still uses PR_CHANGED_FILES_TOTAL/,
    ],
    'the check step can be skipped': [
      (g) =>
        g.replace(
          '      - name: Check the PR against the policy\n',
          '      - name: Check the PR against the policy\n        if: github.event.pull_request.draft == false\n',
        ),
      /the check step has an if:/,
    ],
  };

  for (const [name, [mutate, expected]] of Object.entries(mutants)) {
    test(`@INFRA-14f the checker reacts to one change: ${name}`, () => {
      const text = mutate(good());
      assert.notEqual(text, good(), `${name}: the mutation changed nothing`);
      const problems = workflowProblems(text, prefixes);
      if (expected === null) assert.deepEqual(problems, []);
      else assert.match(problems.join('\n'), expected, `reported:\n${problems.join('\n')}`);
    });
  }
});

describe('@INFRA-14f The pr-policy workflow is judged by main and lists names from git for the exact head commit (@unit @security)', () => {
  test('@INFRA-14f .github/workflows/pr-policy.yml: base checkout, git listing step with its if:, no token, contents: read only', () => {
    const problems = workflowProblems(readFileSync(PR_POLICY_YML, 'utf8'), policyPrefixes());
    assert.deepEqual(problems, [], `pr-policy.yml breaks the story rules:\n${problems.join('\n')}`);
  });

  test('@INFRA-14f the if: of the listing step follows .github/pr-policy.json: a prefix added to the policy alone is reported', () => {
    const real = readFileSync(PR_POLICY_YML, 'utf8');
    const problems = workflowProblems(real, [...policyPrefixes(), 'adr/']);
    assert.match(
      problems.join('\n'),
      /names the prefixes/,
      'the real workflow cannot be out of step with the policy unnoticed',
    );
  });
});

describe('@INFRA-14f The script header says the offending path is percent-encoded (@unit @security)', () => {
  test('@INFRA-14f the leading comment of scripts/pr-policy.mjs names exempt-branch-touches-code and percent-encoding, not JSON', () => {
    // The header is the first block of "//" lines, up to the first line that is not one.
    const all = readFileSync(SCRIPT, 'utf8').split('\n');
    const end = all.findIndex((line) => !line.startsWith('//'));
    const header = all.slice(0, end === -1 ? all.length : end).join('\n');
    assert.match(header, /exempt-branch-touches-code/, 'the header does not name the rule');
    assert.match(header, /percent-encoded/, 'the header does not say the path is percent-encoded');
    assert.doesNotMatch(header, /JSON/, 'the header still says JSON');
  });
});

describe('@INFRA-14f Every INFRA-14e and INFRA-14f test file is run by test:infra-static (@unit)', () => {
  const script = () =>
    JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts['test:infra-static'];

  /** Turns one `tests/infra/...` word of the script into a regular expression ("*" stays in one segment). */
  const patternOf = (word) =>
    new RegExp(
      `^${word
        .split('*')
        .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*')}$`,
    );

  /** The files in `files` (repo-relative) that no `tests/infra/` word of the script text matches. */
  const uncovered = (scriptText, files) => {
    const words = scriptText.split(/\s+/).filter((w) => w.startsWith('tests/infra/'));
    return files.filter((file) => !words.some((word) => patternOf(word).test(file)));
  };

  const filesOnDisk = () =>
    readdirSync(INFRA_TESTS)
      .filter((f) => /^INFRA-14[ef]\..*\.test\.mjs$/.test(f))
      .sort()
      .map((f) => `tests/infra/${f}`);

  test('@INFRA-14f the checker finds a file that no pattern matches, and accepts a wildcard that matches', () => {
    assert.deepEqual(
      uncovered('node --test tests/infra/INFRA-14e.*.test.mjs', [
        'tests/infra/INFRA-14f.policy.test.mjs',
      ]),
      ['tests/infra/INFRA-14f.policy.test.mjs'],
    );
    assert.deepEqual(
      uncovered('node --test tests/infra/INFRA-14f.*.test.mjs', [
        'tests/infra/INFRA-14f.policy.test.mjs',
      ]),
      [],
    );
    assert.deepEqual(
      uncovered('node --test tests/infra/INFRA-14f.policy.test.mjs', [
        'tests/infra/INFRA-14f.static.test.mjs',
      ]),
      ['tests/infra/INFRA-14f.static.test.mjs'],
    );
  });

  test('@INFRA-14f test:infra-static has a pattern for INFRA-14f.*.test.mjs, and every 14e and 14f test file on disk is matched', () => {
    const files = filesOnDisk();
    for (const expected of [
      'tests/infra/INFRA-14f.policy.test.mjs',
      'tests/infra/INFRA-14f.static.test.mjs',
    ]) {
      assert.ok(files.includes(expected), `${expected} is missing on disk`);
    }
    assert.match(
      script(),
      /tests\/infra\/INFRA-14f\.\*\.test\.mjs/,
      'no INFRA-14f pattern in test:infra-static',
    );
    assert.deepEqual(
      uncovered(script(), files),
      [],
      'test files that test:infra-static does not run',
    );
  });
});
