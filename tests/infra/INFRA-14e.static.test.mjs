// INFRA-14e static tests (@unit, @security): the "Checkable rules" about files rather than behaviour
// (docs/stories/INFRA-14e.md, issue #274): the docsOnlyExempt key of .github/pr-policy.json, the file-listing
// step of the pr-policy job in .github/workflows/pr-policy.yml, the script header, and the wiring of the new
// tests into `pnpm verify`. Needs node only: no YAML library (the repo has none), so the checker reads the
// indentation of the file, as INFRA-14a.static.test.mjs does (its helpers are not exported, so the few that
// are needed are repeated here). The checker is itself tested against a good and a bad sample in
// tests/infra/fixtures/INFRA-14e/workflows/ and against one-line mutations of the good one, so a checker
// that can never fail would fail here. Run: node --test tests/infra/INFRA-14e.static.test.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const PR_POLICY_YML = join(ROOT, '.github', 'workflows', 'pr-policy.yml');
const POLICY_JSON = join(ROOT, '.github', 'pr-policy.json');
const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const FIXTURE_WORKFLOWS = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14e', 'workflows');
const fixture = (name) => readFileSync(join(FIXTURE_WORKFLOWS, name), 'utf8');
const TOKEN_NAME = /GH_TOKEN|GITHUB_TOKEN|github\.token/;

// ---------------------------------------------------------------------------------------------------
// Indentation-based reader (same shapes as INFRA-14a.static.test.mjs: "key: value", "key:" + block).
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

const stepText = (step) => step.map((l) => l.text).join('\n');

/** The value of one `env:` key of a step, or null. */
const stepEnv = (step, key) => inlineValue(childrenOf(step, 'env', 8) ?? [], key, 10);

/**
 * Problems with how the pr-policy job lists the PR's files for the docs-only rule (INFRA-14e). Empty means
 * it conforms. Rules: exactly one listing step (`gh api` on the PR's files endpoint) before the step that
 * runs the script; it pages (`--paginate`) and keeps a rename's previous name; the token is on it and on no
 * other step, and in no workflow- or job-level env; a failure of the step cannot be swallowed; the script's
 * step receives the total and the entries path, and the path is the file the listing step writes; the
 * job's permissions are contents: read, optionally plus pull-requests: read.
 *
 * @param {string} text the workflow file's text.
 * @returns {string[]} one message per broken rule.
 */
function listingProblems(text) {
  const lines = readLines(text);
  const job = jobsOf(lines)['pr-policy'];
  if (!job) return ['no job with the id "pr-policy"'];
  const problems = [];
  const steps = stepsOf(job);

  const listing = steps.filter(
    (st) => /\bgh\s+api\b/.test(stepText(st)) && /\/files\b/.test(stepText(st)),
  );
  const checkIndex = steps.findIndex((st) =>
    /scripts\/pr-policy\.mjs\s+check\b/.test(stepText(st)),
  );
  if (checkIndex === -1)
    problems.push('job pr-policy has no step that runs "scripts/pr-policy.mjs check"');
  if (listing.length !== 1) {
    problems.push(
      `job pr-policy must have exactly one step that lists the PR's files with gh api (found ${listing.length})`,
    );
    return problems;
  }
  const [list] = listing;
  const listText = stepText(list);
  if (!/--paginate\b/.test(listText))
    problems.push('the listing step does not use gh api --paginate');
  if (!/previous_filename/.test(listText))
    problems.push(
      'the listing step does not read previous_filename, so a rename would hide its old name',
    );
  if (!TOKEN_NAME.test(listText)) problems.push('the token is not on the listing step');
  if (checkIndex !== -1 && steps.indexOf(list) > checkIndex)
    problems.push('the listing step must run before the step that runs the script');

  for (const st of steps) {
    if (st !== list && TOKEN_NAME.test(stepText(st)))
      problems.push(`line ${st[0].number}: the token is on a step other than the listing step`);
  }
  if (TOKEN_NAME.test((childrenOf(lines, 'env') ?? []).map((l) => l.text).join('\n')))
    problems.push('the token is set in the workflow-level env:, so every step sees it');
  if (TOKEN_NAME.test((childrenOf(job, 'env', 4) ?? []).map((l) => l.text).join('\n')))
    problems.push('the token is set in the job-level env:, so every step sees it');

  if (
    list.some((l) => l.indent === 8 && /^continue-on-error:\s*(true|\$\{\{)/.test(l.text)) ||
    /\|\|/.test(listText)
  )
    problems.push(
      'the listing step can fail without turning the job red (continue-on-error or "||")',
    );

  if (checkIndex !== -1) {
    const check = steps[checkIndex];
    if (
      !/^\$\{\{\s*github\.event\.pull_request\.changed_files\s*\}\}$/.test(
        stepEnv(check, 'PR_CHANGED_FILES_TOTAL') ?? '',
      )
    )
      problems.push(
        'the script step must set env PR_CHANGED_FILES_TOTAL: ${{ github.event.pull_request.changed_files }}',
      );
    const path = /^\$\{\{\s*runner\.temp\s*\}\}\/(\S+)$/.exec(
      stepEnv(check, 'PR_CHANGED_ENTRIES_PATH') ?? '',
    );
    if (!path)
      problems.push(
        'the script step must set env PR_CHANGED_ENTRIES_PATH: ${{ runner.temp }}/<file>',
      );
    else if (
      !new RegExp(`>\\s*"?\\$RUNNER_TEMP/${path[1].replaceAll('.', '\\.')}"?`).test(listText)
    )
      problems.push(
        `the listing step does not write "$RUNNER_TEMP/${path[1]}", the file PR_CHANGED_ENTRIES_PATH names`,
      );
  }

  const perms = permissionsOf(job, 4);
  const ok =
    perms !== null &&
    perms.contents === 'read' &&
    Object.keys(perms).every(
      (k) => k === 'contents' || (k === 'pull-requests' && perms[k] === 'read'),
    );
  if (!ok)
    problems.push(
      `job pr-policy must declare permissions contents: read, optionally plus pull-requests: read, got ${JSON.stringify(perms)}`,
    );
  return problems;
}

describe('@INFRA-14e The workflow checker accepts a good sample and reports every break in a bad one (@unit)', () => {
  test('@INFRA-14e the good sample has no problems', () => {
    assert.deepEqual(listingProblems(fixture('good-pr-policy.yml')), []);
  });

  test('@INFRA-14e the bad sample is reported for each rule it breaks', () => {
    const problems = listingProblems(fixture('bad-pr-policy.yml')).join('\n');
    for (const expected of [
      /does not use gh api --paginate/,
      /does not read previous_filename/,
      /the token is not on the listing step/,
      /the token is on a step other than the listing step/,
      /can fail without turning the job red/,
      /PR_CHANGED_FILES_TOTAL/,
      /does not write "\$RUNNER_TEMP\/entries\.jsonl"/,
      /job pr-policy must declare permissions/,
    ]) {
      assert.match(problems, expected, `checker missed: ${expected}\nreported:\n${problems}`);
    }
  });

  test('@INFRA-14e each one-line mutation of the good sample is reported', () => {
    const good = fixture('good-pr-policy.yml');
    const mutants = {
      'no --paginate': [good.replace(' --paginate', ''), /does not use gh api --paginate/],
      'token removed from the listing step': [
        good.replace(/ {10}GH_TOKEN: .*\n(?= {10}PR_NUMBER)/, ''),
        /the token is not on the listing step/,
      ],
      'token added to the script step': [
        good.replace(
          'PR_TITLE: ${{ github.event.pull_request.title }}',
          'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          PR_TITLE: ${{ github.event.pull_request.title }}',
        ),
        /the token is on a step other than the listing step/,
      ],
      'token at job level': [
        good.replace(
          '    runs-on: ubuntu-latest\n    permissions:\n      contents: read\n      pull-requests: read',
          '    runs-on: ubuntu-latest\n    env:\n      GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n    permissions:\n      contents: read\n      pull-requests: read',
        ),
        /job-level env/,
      ],
      'continue-on-error on the listing step': [
        good.replace(
          '      - name: List the changed files\n        env:\n          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          PR_NUMBER: ${{ github.event.pull_request.number }}\n        run: |\n          gh api --paginate "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER/files" \\\n            --jq \'.[] | {name',
          '      - name: List the changed files\n        continue-on-error: true\n        env:\n          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          PR_NUMBER: ${{ github.event.pull_request.number }}\n        run: |\n          gh api --paginate "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER/files" \\\n            --jq \'.[] | {name',
        ),
        /can fail without turning the job red/,
      ],
      'failure swallowed with ||': [
        good.replace(
          'entries.jsonl"\n      - name: Check',
          'entries.jsonl" || true\n      - name: Check',
        ),
        /can fail without turning the job red/,
      ],
      'total not passed': [
        good.replace(/ {10}PR_CHANGED_FILES_TOTAL: .*\n/, ''),
        /PR_CHANGED_FILES_TOTAL/,
      ],
      'entries path not passed': [
        good.replace(/ {10}PR_CHANGED_ENTRIES_PATH: .*\n/, ''),
        /PR_CHANGED_ENTRIES_PATH/,
      ],
      'previous name dropped': [good.replace('previous_filename', 'filename'), /previous_filename/],
      'write permission': [
        good.replace('pull-requests: read', 'pull-requests: write'),
        /job pr-policy must declare permissions/,
      ],
    };
    for (const [name, [text, expected]] of Object.entries(mutants)) {
      assert.notEqual(text, good, `${name}: the mutation changed nothing`);
      assert.match(listingProblems(text).join('\n'), expected, name);
    }
  });

  test('@INFRA-14e contents: read alone is accepted for the pr-policy job', () => {
    const good = fixture('good-pr-policy.yml');
    const readOnly = good.replace(
      '    permissions:\n      contents: read\n      pull-requests: read\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n      # The token',
      '    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n        with:\n          persist-credentials: false\n      # The token',
    );
    assert.notEqual(readOnly, good, 'the mutation changed nothing');
    assert.deepEqual(listingProblems(readOnly), []);
  });
});

describe('@INFRA-14e The pr-policy workflow lists the PR files for the docs-only rule (@unit @security)', () => {
  test('@INFRA-14e .github/workflows/pr-policy.yml has the listing step, the token on it alone, the two env values and the permissions', () => {
    const problems = listingProblems(readFileSync(PR_POLICY_YML, 'utf8'));
    assert.deepEqual(problems, [], `pr-policy.yml breaks the story rules:\n${problems.join('\n')}`);
  });
});

describe('@INFRA-14e The policy file holds the docs-only rule and the five 14a prefixes (@unit @security)', () => {
  const policy = () => JSON.parse(readFileSync(POLICY_JSON, 'utf8'));

  test('@INFRA-14e docsOnlyExempt has the head prefixes, the file and the folder from the story', () => {
    assert.deepEqual(policy().docsOnlyExempt, {
      headPrefixes: ['docs/', 'design/'],
      files: ['CHANGELOG.md'],
      folders: ['docs/'],
    });
  });

  test('@INFRA-14e exemptPrefixes is still exactly the five 14a prefixes, with no docs/ and no design/', () => {
    assert.deepEqual(policy().exemptPrefixes, [
      'prd/',
      'meta/',
      'plan/',
      'renovate/',
      'dependabot/',
    ]);
  });
});

describe('@INFRA-14e The script header names the one exception to "output never repeats PR text" (@unit @security)', () => {
  test('@INFRA-14e the leading comment of scripts/pr-policy.mjs names exempt-branch-touches-code and JSON quoting', () => {
    // The header is the first block of "//" lines, up to the first line that is not one.
    const all = readFileSync(SCRIPT, 'utf8').split('\n');
    const end = all.findIndex((line) => !line.startsWith('//'));
    const header = all.slice(0, end === -1 ? all.length : end).join('\n');
    assert.match(header, /exempt-branch-touches-code/, 'the header does not name the rule');
    assert.match(header, /JSON/, 'the header does not say the path is JSON-quoted');
  });
});

describe('@INFRA-14e The new tests run inside pnpm verify through test:infra-static (@unit)', () => {
  test('@INFRA-14e the test:infra-static script runs the INFRA-14e test files', () => {
    const script = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts[
      'test:infra-static'
    ];
    const covers = (file) =>
      script.includes(file) || script.includes('tests/infra/INFRA-14e.*.test.mjs');
    for (const file of [
      'tests/infra/INFRA-14e.policy.test.mjs',
      'tests/infra/INFRA-14e.static.test.mjs',
    ]) {
      assert.ok(covers(file), `test:infra-static does not run ${file}`);
    }
  });
});
