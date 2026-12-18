// INFRA-14e behaviour tests (@unit, two @security): the docs-only exemption of the PR policy check
// (docs/stories/INFRA-14e.md, issue #274). They call checkPr from scripts/pr-policy.mjs directly.
// INFRA-14f (docs/stories/INFRA-14f.md, issue #293) replaced the file-list input: checkPr now takes
// `changedNames` (every changed name once, a rename as two names) and prints the first offending path
// percent-encoded. The tests below keep the 14e rows and read them through the new input. Removed on purpose,
// each listed in the 14f PR: the "file-list-truncated" rows, and every CLI test that fed the old
// PR_CHANGED_FILES_TOTAL and PR_CHANGED_ENTRIES_PATH (INFRA-14f.policy.test.mjs has their replacements).
// Needs node only: no network, no GitHub, no Docker. Run: node --test tests/infra/INFRA-14e.policy.test.mjs
//
// Rule of the tests: a failure means missing behaviour. The tests read the real policy file, and every test
// first requires its `docsOnlyExempt` key, so a test that would pass with the feature deleted still fails.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const POLICY_PATH = join(ROOT, '.github', 'pr-policy.json');
const FIXTURES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14e');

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
const rulesOf = (result) => result.violations.map((v) => v.rule);

/** The names git lists for the story's `<files>` notation: a pair [current, previous] is a rename, two names. */
const namesOf = (items) => items.flat();
/** The story's `<files>` notation for a test name. */
const notation = (items) =>
  items
    .map((item) => (Array.isArray(item) ? `${item[0]} (renamed from ${item[1]})` : item))
    .join(', ');

/** Output must hold no line that GitHub would read as a workflow command. */
const noCommandLine = (text) => !text.split('\n').some((line) => line.startsWith('::'));

/** Percent-encoding of the INFRA-14f definition: UTF-8 bytes of every char outside A-Za-z0-9._/- . */
const encoded = (text) =>
  [...text]
    .map((ch) =>
      /[A-Za-z0-9._/-]/.test(ch)
        ? ch
        : [...Buffer.from(ch, 'utf8')]
            .map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`)
            .join(''),
    )
    .join('');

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
      const result = checkPr({
        title: 'Update the changelog',
        head,
        body: bareBody(),
        policy: loadPolicy(),
        changedNames: namesOf(files),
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
      const result = checkPr({
        title: 'Update the changelog',
        head,
        body: bareBody(),
        policy: loadPolicy(),
        changedNames: namesOf(files),
      });
      assert.equal(result.passed, false, result.message);
      assert.ok(
        rulesOf(result).includes('exempt-branch-touches-code'),
        `rule id exempt-branch-touches-code missing, got: ${result.message}`,
      );
      // INFRA-14f: the path is printed percent-encoded, in double quotes, at the end of the line.
      const quoted = `"${encoded(path)}"`;
      assert.ok(
        result.message
          .split('\n')
          .some(
            (line) =>
              line.startsWith('- exempt-branch-touches-code:') && line.endsWith(` ${quoted}`),
          ),
        `a line starting "- exempt-branch-touches-code:" must hold ${quoted}, got:\n${result.message}`,
      );
      // Only the first offending path is named, so a long file list cannot flood the log.
      const names = namesOf(files);
      const isAllowed = (n) => n === 'CHANGELOG.md' || n.startsWith('docs/');
      const later = names.filter((n) => !isAllowed(n) && n !== path);
      for (const name of later) {
        assert.ok(
          !result.message.includes(encoded(name)),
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
      const input = {
        title,
        body: bareBody(),
        policy,
        changedNames: ['CHANGELOG.md'],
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
      changedNames: ['scripts/pr-policy.mjs', 'apps/api/src/auth/session.ts'],
    });
    assert.equal(result.passed, true, result.message);
    assert.equal(result.exemptPrefix, 'plan/');
    assert.deepEqual(result.violations, []);
  });
});
