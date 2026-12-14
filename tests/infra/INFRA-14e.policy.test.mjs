// INFRA-14e behaviour tests (@unit, two @security): the docs-only exemption of the PR policy check
// (docs/stories/INFRA-14e.md, issue #274). They call checkPr from scripts/pr-policy.mjs directly and run
// `node scripts/pr-policy.mjs check` with the two new inputs for the exit-code rules.
// Needs node only: no network, no GitHub, no Docker. Run: node --test tests/infra/INFRA-14e.policy.test.mjs
//
// THE INTERFACE THE DEVELOPER BUILDS (the tests are the contract; it extends INFRA-14a.policy.test.mjs)
// ----------------------------------------------------------------------------------------------------
//   checkPr({ title, body, head, policy, changedEntries, changedFilesTotal }) -> the 14a result shape
//     changedEntries     [{ name: string, previous: string | null }], one per GitHub API entry, in API order.
//     changedFilesTotal  integer, the PR's `changed_files`.
//     Both are read only when the head is a docs-only candidate (starts with a policy.docsOnlyExempt
//     headPrefix, carries no story ID per HEAD_SOURCE); otherwise they may be undefined.
//   Candidate rules, in order: listed (changedEntries.length) < total -> violation "file-list-truncated";
//     else the first name (current name, then previous name, entry by entry) that is neither a
//     docsOnlyExempt.files entry nor under a docsOnlyExempt.folders prefix -> violation
//     "exempt-branch-touches-code", whose message line is   - exempt-branch-touches-code: ... "<path>"
//     with <path> written by JSON.stringify; else passed, with message containing
//     exempt because of the prefix "<prefix>"  where <prefix> is the matching headPrefix.
//   RULE_IDS gains "exempt-branch-touches-code" and "file-list-truncated".
//   CLI `check` env gains PR_CHANGED_FILES_TOTAL (integer) and PR_CHANGED_ENTRIES_PATH (JSON lines file).
//     For a docs-only candidate a missing or non-numeric total, a missing or unreadable file, or a line
//     that is not valid JSON is exit code 2. Story heads and the other exempt prefixes ignore both.
//
// Rule of the tests: a failure means missing behaviour. The tests read the real policy file, and every test
// first requires its `docsOnlyExempt` key, so a test that would pass with the feature deleted still fails.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const POLICY_PATH = join(ROOT, '.github', 'pr-policy.json');
const FIXTURES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14e');
const FIXTURES_14A = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14a');

/** Imports the script on first use, so a missing file fails each test with its own clear error. */
let scriptModule;
const loadScript = () => (scriptModule ??= import(pathToFileURL(SCRIPT).href));

/**
 * The real policy file, after requiring the `docsOnlyExempt` key. Without the key the feature does not
 * exist, so every test that depends on the exemption (or on its limits) fails here, for that reason.
 */
function loadPolicy() {
  const policy = JSON.parse(readFileSync(POLICY_PATH, 'utf8'));
  assert.deepEqual(
    policy.docsOnlyExempt,
    { headPrefixes: ['docs/', 'design/'], files: ['CHANGELOG.md'], folders: ['docs/'] },
    '.github/pr-policy.json has no docsOnlyExempt key as the story defines it',
  );
  return policy;
}

const bareBody = () => readFileSync(join(FIXTURES, 'bodies', 'bare.md'), 'utf8');
const completeBody = () => readFileSync(join(FIXTURES_14A, 'bodies', 'complete.md'), 'utf8');
const entriesFile = (name) => join(FIXTURES, 'entries', name);
const rulesOf = (result) => result.violations.map((v) => v.rule);

/**
 * Builds API entries from a short notation: a string is a plain entry, a pair [current, previous] is a
 * rename (one entry holding two names).
 */
const entriesOf = (items) =>
  items.map((item) =>
    Array.isArray(item) ? { name: item[0], previous: item[1] } : { name: item, previous: null },
  );
/** The story's `<files>` notation for a test name. */
const notation = (items) =>
  items
    .map((item) => (Array.isArray(item) ? `${item[0]} (renamed from ${item[1]})` : item))
    .join(', ');
/** `count` plain entries that are all under docs/. */
const docsEntries = (count) =>
  Array.from({ length: count }, (_, i) => ({ name: `docs/f${i}.md`, previous: null }));

/** Output must hold no line that GitHub would read as a workflow command. */
const noCommandLine = (text) => !text.split('\n').some((line) => line.startsWith('::'));

/** Runs the CLI as the workflow would: PATH plus the given variables only, in a directory outside the repo. */
function runCli(args, env, cwd) {
  assert.ok(existsSync(SCRIPT), 'scripts/pr-policy.mjs does not exist yet');
  const run = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, ...env },
    timeout: 20_000,
  });
  return {
    status: run.status,
    stdout: run.stdout,
    stderr: run.stderr,
    both: `${run.stdout}${run.stderr}`,
  };
}

/** A temp directory removed after the callback, even when an assertion throws. */
function inTempDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'infra-14e-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('@INFRA-14e A docs or design branch that changes only the changelog and docs is exempt (@unit)', () => {
  /** @type {Array<[string, Array<string | string[]>, string]>} head, changed files, expected prefix */
  const rows = [
    ['docs/changelog-arch-04b', ['CHANGELOG.md'], 'docs/'],
    ['docs/changelog-20261213', ['CHANGELOG.md', 'docs/ops/pr-policy.md'], 'docs/'],
    ['docs/INFRA-05-changelog', ['CHANGELOG.md'], 'docs/'],
    ['docs/guides-rename', [['docs/guides/new.md', 'docs/guides/old.md']], 'docs/'],
    ['design/glossary', ['docs/design/glossary.md', 'docs/design/theme.css'], 'design/'],
  ];

  for (const [head, files, prefix] of rows) {
    test(`@INFRA-14e A docs or design branch that changes only the changelog and docs is exempt: head "${head}", files "${notation(files)}"`, async () => {
      const { checkPr } = await loadScript();
      const entries = entriesOf(files);
      const result = checkPr({
        title: 'Update the changelog',
        head,
        body: bareBody(),
        policy: loadPolicy(),
        changedEntries: entries,
        changedFilesTotal: entries.length,
      });
      assert.deepEqual(result.violations, []);
      assert.equal(result.passed, true, result.message);
      assert.ok(
        result.message.includes(`exempt because of the prefix "${prefix}"`),
        `message must say it, got: ${result.message}`,
      );
    });
  }
});

describe('@INFRA-14e Any other changed file on an exempt branch fails and the first one is named (@unit @security)', () => {
  const NEWLINE_NAME = 'apps/x\n::warning::y';
  /** @type {Array<[string, Array<string | string[]>, string]>} head, changed files, first offending path */
  const rows = [
    [
      'docs/changelog-20261213',
      ['CHANGELOG.md', 'scripts/pr-policy.mjs', 'apps/api/src/auth/session.ts'],
      'scripts/pr-policy.mjs',
    ],
    ['docs/changelog-20261213', ['.github/workflows/verify.yml'], '.github/workflows/verify.yml'],
    [
      'design/glossary',
      ['docs/design/glossary.md', 'apps/web/src/app/page.tsx'],
      'apps/web/src/app/page.tsx',
    ],
    ['docs/guides-move', [['docs/guides/new.md', 'apps/web/guide.md']], 'apps/web/guide.md'],
    ['docs/notes', ['Docs/notes.md'], 'Docs/notes.md'],
    ['docs/notes', ['docs-old/notes.md'], 'docs-old/notes.md'],
    ['docs/changelog-x', ['packages/db/CHANGELOG.md'], 'packages/db/CHANGELOG.md'],
    ['docs/notes', ['docs/ok.md', NEWLINE_NAME], NEWLINE_NAME],
  ];

  for (const [head, files, path] of rows) {
    const label = path === NEWLINE_NAME ? 'newline-name' : path;
    test(`@INFRA-14e Any other changed file on an exempt branch fails and the first one is named: head "${head}", files "${notation(files).replace(NEWLINE_NAME, 'docs/ok.md, newline-name')}", path "${label}"`, async () => {
      const { checkPr } = await loadScript();
      const entries = entriesOf(files);
      const result = checkPr({
        title: 'Update the changelog',
        head,
        body: bareBody(),
        policy: loadPolicy(),
        changedEntries: entries,
        changedFilesTotal: entries.length,
      });
      assert.equal(result.passed, false, result.message);
      assert.ok(
        rulesOf(result).includes('exempt-branch-touches-code'),
        `rule id exempt-branch-touches-code missing, got: ${result.message}`,
      );
      const quoted = JSON.stringify(path);
      assert.ok(
        result.message
          .split('\n')
          .some(
            (line) => line.startsWith('- exempt-branch-touches-code:') && line.includes(quoted),
          ),
        `a line starting "- exempt-branch-touches-code:" must hold ${quoted}, got:\n${result.message}`,
      );
      // Only the first offending path is named, so a long file list cannot flood the log.
      const names = entries.flatMap((e) => [e.name, e.previous]).filter((n) => n !== null);
      const isAllowed = (n) => n === 'CHANGELOG.md' || n.startsWith('docs/');
      const later = names.filter((n) => !isAllowed(n) && n !== path);
      for (const name of later) {
        assert.ok(
          !result.message.includes(JSON.stringify(name)),
          `a later offending path ${JSON.stringify(name)} must not be named`,
        );
      }
      assert.ok(noCommandLine(result.message), `a line starts with "::":\n${result.message}`);
    });
  }

  test('@INFRA-14e the two new rule ids are exported in RULE_IDS', async () => {
    const { RULE_IDS } = await loadScript();
    for (const rule of ['exempt-branch-touches-code', 'file-list-truncated']) {
      assert.ok(RULE_IDS.includes(rule), `RULE_IDS lacks ${rule}`);
    }
  });
});

describe('@INFRA-14e A file list that GitHub cut short is never read as docs-only (@unit @security)', () => {
  const rows = [
    [3001, 3000, 'fails', 'file-list-truncated'],
    [12, 7, 'fails', 'file-list-truncated'],
    [3000, 3000, 'passes', 'exempt because of the prefix "docs/"'],
    [12, 12, 'passes', 'exempt because of the prefix "docs/"'],
  ];

  for (const [total, listed, outcome, text] of rows) {
    test(`@INFRA-14e A file list that GitHub cut short is never read as docs-only: total ${total}, listed ${listed}, ${outcome}`, async () => {
      const { checkPr } = await loadScript();
      const result = checkPr({
        title: 'Update the changelog',
        head: 'docs/changelog-20261213',
        body: bareBody(),
        policy: loadPolicy(),
        changedEntries: docsEntries(listed),
        changedFilesTotal: total,
      });
      assert.equal(result.passed, outcome === 'passes', result.message);
      assert.ok(
        result.message.includes(text),
        `output must contain "${text}", got: ${result.message}`,
      );
      if (outcome === 'fails') {
        assert.ok(rulesOf(result).includes('file-list-truncated'), rulesOf(result).join());
      }
    });
  }
});

describe('@INFRA-14e A head that carries a story ID, or is not an exempt kind, keeps the story rules (@unit)', () => {
  const rows = [
    ['design/ARCH-04b-design-md-v1-r2', 'ARCH-04b: DESIGN.md version one', 'missing-closes'],
    ['story/INFRA-99-example', 'INFRA-99: Example', 'missing-closes'],
    ['fix/typo', 'Fix a typo', 'unknown-branch-kind'],
    ['Docs/changelog', 'Update the changelog', 'unknown-branch-kind'],
    ['docsy/changelog', 'Update the changelog', 'unknown-branch-kind'],
  ];

  for (const [head, title, rule] of rows) {
    test(`@INFRA-14e A head that carries a story ID, or is not an exempt kind, keeps the story rules: head "${head}" fails ${rule}`, async () => {
      const { checkPr } = await loadScript();
      const policy = loadPolicy();
      const entries = entriesOf(['CHANGELOG.md']);
      const input = {
        title,
        body: bareBody(),
        policy,
        changedEntries: entries,
        changedFilesTotal: 1,
      };
      // Control: the same changed files on a plain docs/ head pass, so the failure below comes from the head.
      const control = checkPr({ ...input, head: 'docs/control' });
      assert.equal(
        control.passed,
        true,
        `control head docs/control must be exempt: ${control.message}`,
      );

      const result = checkPr({ ...input, head });
      assert.equal(result.passed, false, result.message);
      assert.ok(rulesOf(result).includes(rule), `rule ${rule} missing, got: ${result.message}`);
      assert.ok(result.message.includes(rule), `message must name ${rule}`);
    });
  }
});

describe('@INFRA-14e The other exempt prefixes stay exempt whatever they change (@unit)', () => {
  const prefixes = [
    ['prd/step-2-sign-in', 'prd/'],
    ['meta/hook-gaps', 'meta/'],
    ['plan/p0-step-2', 'plan/'],
    ['renovate/github-actions', 'renovate/'],
    ['dependabot/npm/foo', 'dependabot/'],
  ];

  for (const [head, prefix] of prefixes) {
    test(`@INFRA-14e head "${head}" is exempt because of the prefix "${prefix}" with no file-list input at all`, async () => {
      const { checkPr } = await loadScript();
      const result = checkPr({
        title: 'Update the example',
        head,
        body: bareBody(),
        policy: loadPolicy(),
      });
      assert.equal(result.passed, true, result.message);
      assert.equal(result.exemptPrefix, prefix);
      assert.ok(
        result.message.includes(`exempt because of the prefix "${prefix}"`),
        result.message,
      );
    });
  }

  test('@INFRA-14e a plan/ head that changes code still passes, and its file list is ignored', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'Update the plan',
      head: 'plan/p0-step-2',
      body: bareBody(),
      policy: loadPolicy(),
      changedEntries: entriesOf(['scripts/pr-policy.mjs', 'apps/api/src/auth/session.ts']),
      changedFilesTotal: 99,
    });
    assert.equal(result.passed, true, result.message);
    assert.equal(result.exemptPrefix, 'plan/');
    assert.deepEqual(result.violations, []);
  });
});

describe('@INFRA-14e The CLI reads the file list and refuses bad inputs on a docs-only candidate (@unit @security)', () => {
  const docsEnv = {
    PR_TITLE: 'Update the changelog',
    PR_HEAD_REF: 'docs/changelog-20261213',
  };
  const withBare = (extra) => ({ ...docsEnv, PR_BODY: bareBody(), ...extra });

  test('@INFRA-14e check exits 0 and says exempt for a docs-only entries file whose count matches', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        withBare({
          PR_CHANGED_FILES_TOTAL: '2',
          PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl'),
        }),
        cwd,
      );
      assert.equal(run.status, 0, run.both);
      assert.ok(run.stdout.includes('exempt because of the prefix "docs/"'), run.both);
    });
  });

  test('@INFRA-14e check exits 1 with file-list-truncated when the file holds fewer entries than the total', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        withBare({
          PR_CHANGED_FILES_TOTAL: '5',
          PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl'),
        }),
        cwd,
      );
      assert.equal(run.status, 1, run.both);
      assert.ok(run.stdout.includes('file-list-truncated'), run.both);
    });
  });

  test('@INFRA-14e check exits 1 and names only the first offending path, JSON-quoted', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        withBare({
          PR_CHANGED_FILES_TOTAL: '3',
          PR_CHANGED_ENTRIES_PATH: entriesFile('touches-code.jsonl'),
        }),
        cwd,
      );
      assert.equal(run.status, 1, run.both);
      assert.ok(run.stdout.includes('exempt-branch-touches-code'), run.both);
      assert.ok(run.stdout.includes('"scripts/pr-policy.mjs"'), run.both);
      assert.ok(!run.stdout.includes('session.ts'), `a later path is named:\n${run.stdout}`);
    });
  });

  test('@INFRA-14e a file name with a line feed and a "::" line stays one JSON-quoted line in the output', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        withBare({
          PR_CHANGED_FILES_TOTAL: '2',
          PR_CHANGED_ENTRIES_PATH: entriesFile('newline-name.jsonl'),
        }),
        cwd,
      );
      assert.equal(run.status, 1, run.both);
      assert.ok(run.stdout.includes('"apps/x\\n::warning::y"'), run.both);
      assert.ok(noCommandLine(run.stdout), `stdout has a line starting with "::":\n${run.stdout}`);
      assert.ok(noCommandLine(run.stderr), `stderr has a line starting with "::":\n${run.stderr}`);
    });
  });

  /** @type {Array<[string, Record<string, string>]>} what is wrong, the environment that shows it */
  const badInputs = [
    [
      'PR_CHANGED_FILES_TOTAL is missing',
      { PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl') },
    ],
    [
      'PR_CHANGED_FILES_TOTAL is not a number',
      { PR_CHANGED_FILES_TOTAL: 'abc', PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl') },
    ],
    [
      'PR_CHANGED_FILES_TOTAL is a number followed by text',
      { PR_CHANGED_FILES_TOTAL: '12x', PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl') },
    ],
    [
      'PR_CHANGED_FILES_TOTAL is empty',
      { PR_CHANGED_FILES_TOTAL: '', PR_CHANGED_ENTRIES_PATH: entriesFile('docs-only.jsonl') },
    ],
    ['PR_CHANGED_ENTRIES_PATH is missing', { PR_CHANGED_FILES_TOTAL: '2' }],
    [
      'PR_CHANGED_ENTRIES_PATH names a file that does not exist',
      { PR_CHANGED_FILES_TOTAL: '2', PR_CHANGED_ENTRIES_PATH: entriesFile('no-such-file.jsonl') },
    ],
    [
      'an entries line is not valid JSON',
      { PR_CHANGED_FILES_TOTAL: '2', PR_CHANGED_ENTRIES_PATH: entriesFile('bad-json-line.jsonl') },
    ],
  ];

  for (const [what, env] of badInputs) {
    test(`@INFRA-14e check exits 2, never a pass, when ${what}`, () => {
      loadPolicy();
      inTempDir((cwd) => {
        const run = runCli(['check'], withBare(env), cwd);
        assert.equal(run.status, 2, run.both);
        assert.ok(!run.stdout.includes('exempt because'), `a pass was printed:\n${run.stdout}`);
      });
    });
  }

  test('@INFRA-14e a story head ignores the new inputs, even when they are bad', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const storyEnv = {
        PR_TITLE: 'INFRA-99: Example title',
        PR_HEAD_REF: 'story/INFRA-99-example',
        PR_CHANGED_FILES_TOTAL: 'abc',
        PR_CHANGED_ENTRIES_PATH: entriesFile('no-such-file.jsonl'),
      };
      const complete = runCli(['check'], { ...storyEnv, PR_BODY: completeBody() }, cwd);
      assert.equal(complete.status, 0, complete.both);
      const bare = runCli(['check'], { ...storyEnv, PR_BODY: bareBody() }, cwd);
      assert.equal(bare.status, 1, bare.both);
      assert.ok(bare.stdout.includes('missing-closes'), bare.both);
    });
  });

  test('@INFRA-14e a plan/ head ignores the new inputs, even when they are bad, and passes while changing code', () => {
    loadPolicy();
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        {
          PR_TITLE: 'Update the plan',
          PR_HEAD_REF: 'plan/p0-step-2',
          PR_BODY: bareBody(),
          PR_CHANGED_FILES_TOTAL: 'abc',
          PR_CHANGED_ENTRIES_PATH: entriesFile('bad-json-line.jsonl'),
        },
        cwd,
      );
      assert.equal(run.status, 0, run.both);
      assert.ok(run.stdout.includes('exempt because of the prefix "plan/"'), run.both);
    });
  });
});
