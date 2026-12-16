// INFRA-23 static tests (@unit, @security): CodeQL scans product code and workflows, not test files
// (docs/stories/INFRA-23.md, decision D49). Reads `.github/workflows/codeql.yml` as text (the `config` input of
// the init step), `package.json` and `git ls-files`; carries a small matcher for CodeQL's glob rules, tried on
// known paths first. The action pins are read, never hard-coded, so a Renovate bump of `github/codeql-action`
// keeps the suite green. Node built-ins only, no network, no Docker, no YAML dependency.
// Run: node --test tests/infra/INFRA-23.static.test.mjs (any working directory: every read is anchored to ROOT)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const WORKFLOW = '.github/workflows/codeql.yml';
const INFRA_23_SCRIPT_ENTRY = 'tests/infra/INFRA-23.*.test.mjs';
const SELF = 'tests/infra/INFRA-23.static.test.mjs';

/** The seven patterns the story fixes (Definitions and values), in order. */
const EXPECTED_PATTERNS = [
  'tests/**',
  'e2e/**',
  '**/*.test.*',
  '**/*.spec.*',
  '**/__tests__/**',
  '**/__fixtures__/**',
  '**/*.fixture.*',
];

/** Files a pattern may never hide (scenario 4's "must stay" probes). */
const MUST_STAY_PROBES = [
  'apps/api/src/server.ts',
  'packages/services/src/tickets/create-ticket.ts',
  'scripts/worktree-bootstrap.mjs',
  'scripts/merge-gate.sh',
  'evals/src/run.ts',
  '.github/workflows/codeql.yml',
];

// ---------------------------------------------------------------------------------------------------
// CodeQL's glob rules (GitHub docs, "Customizing your advanced setup for code scanning")

/**
 * Whether one path segment matches one pattern segment. `*` matches any run of characters inside the
 * segment; every other character, including `?`, `+`, `[`, `]` and `!`, is literal.
 *
 * @param {string} patternSegment a pattern part without slashes, never `**`.
 * @param {string} name a path part without slashes.
 * @returns {boolean} true when the whole name matches.
 */
function segmentMatches(patternSegment, name) {
  const source = patternSegment
    .split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\!-]/g, '\\$&'))
    .join('[^/]*');
  return new RegExp(`^${source}$`).test(name);
}

/**
 * Whether a pattern, split into segments, matches a whole list of path segments. `**` stands for zero or more
 * folders.
 *
 * @param {string[]} pattern pattern segments.
 * @param {string[]} path path segments.
 * @returns {boolean} true when the pattern covers the entire path.
 */
function segmentsMatch(pattern, path) {
  if (pattern.length === 0) return path.length === 0;
  const [head, ...rest] = pattern;
  if (head === '**') {
    for (let skip = 0; skip <= path.length; skip += 1) {
      if (segmentsMatch(rest, path.slice(skip))) return true;
    }
    return false;
  }
  return path.length > 0 && segmentMatches(head, path[0]) && segmentsMatch(rest, path.slice(1));
}

/**
 * Whether a `paths-ignore` pattern excludes a repository path. The pattern is anchored at the repository root.
 * It excludes the path when it matches the path itself or any folder above it, because CodeQL ignores a
 * matched folder with everything inside it.
 *
 * @param {string} pattern a CodeQL pattern; `**` may only be a whole segment (start, end or between slashes).
 * @param {string} path repository-relative path with forward slashes.
 * @returns {boolean} true when the path is excluded by this pattern.
 * @throws {Error} when `**` is mixed with other characters in one segment, which CodeQL does not allow.
 */
function patternExcludes(pattern, path) {
  const patternSegments = pattern.split('/');
  for (const segment of patternSegments) {
    if (segment.includes('**') && segment !== '**') {
      throw new Error(`pattern "${pattern}": "**" must stand alone between slashes`);
    }
  }
  const pathSegments = path.split('/');
  for (let length = 1; length <= pathSegments.length; length += 1) {
    if (segmentsMatch(patternSegments, pathSegments.slice(0, length))) return true;
  }
  return false;
}

/** Whether any pattern in the list excludes the path. */
const listExcludes = (patterns, path) => patterns.some((pattern) => patternExcludes(pattern, path));

/**
 * The exclusion check scenario 4 describes: refuses a list holding a pattern that would hide product code,
 * tooling or workflows.
 *
 * @param {string[]} patterns the `paths-ignore` patterns.
 * @returns {void}
 * @throws {Error} naming the pattern (in double quotes) and the file it would hide.
 */
function checkExclusionList(patterns) {
  for (const pattern of patterns) {
    const hidden = MUST_STAY_PROBES.find((probe) => patternExcludes(pattern, probe));
    if (hidden) throw new Error(`pattern "${pattern}" would hide ${hidden} from the scan`);
  }
}

// ---------------------------------------------------------------------------------------------------
// Reading codeql.yml as text

/** @param {string} text @returns {number} the number of leading spaces of the line. */
const indentOf = (text) => text.length - text.trimStart().length;

/**
 * The lines of the workflow step that uses `action` (from its `- uses:` line to the line before the next step).
 *
 * @param {string[]} lines workflow lines.
 * @param {string} action for example `github/codeql-action/init`.
 * @returns {{ start: number, end: number }} half-open line range of the step.
 * @throws {assert.AssertionError} when no step uses the action.
 */
function stepRange(lines, action) {
  const start = lines.findIndex((line) => new RegExp(`^\\s*- uses: ${action}@`).test(line));
  assert.notEqual(start, -1, `${WORKFLOW} has no step that uses ${action}`);
  const indent = indentOf(lines[start]);
  let end = start + 1;
  while (end < lines.length && !(lines[end].trim() !== '' && indentOf(lines[end]) <= indent))
    end += 1;
  return { start, end };
}

/**
 * Where the init step's `config` input sits.
 *
 * @param {string[]} lines workflow lines.
 * @returns {{ comment: number, key: number, blockEnd: number } | null} line numbers, or null when the init step
 *   has no `config` input. `comment` is the line above the key (-1 when the key is on the first line);
 *   `blockEnd` is the line after the last block line.
 */
function configRange(lines) {
  const { start, end } = stepRange(lines, 'github/codeql-action/init');
  const key = lines.findIndex((line, i) => i > start && i < end && /^\s+config:/.test(line));
  if (key === -1) return null;
  let blockEnd = key + 1;
  while (
    blockEnd < end &&
    (lines[blockEnd].trim() === '' || indentOf(lines[blockEnd]) > indentOf(lines[key]))
  ) {
    blockEnd += 1;
  }
  while (blockEnd > key + 1 && lines[blockEnd - 1].trim() === '') blockEnd -= 1;
  return { comment: key - 1, key, blockEnd };
}

/**
 * The patterns in the init step's `config` input, read strictly: `config: |`, then `paths-ignore:`, then one
 * `- "<pattern>"` line per pattern, nothing else.
 *
 * @param {string} workflowText the workflow file.
 * @returns {string[]} the patterns in order.
 * @throws {assert.AssertionError} when the input is missing or the block has another shape.
 */
function readExclusionList(workflowText) {
  const lines = workflowText.split('\n');
  const range = configRange(lines);
  assert.ok(
    range,
    `the github/codeql-action/init step in ${WORKFLOW} has no "config" input: INFRA-23 is not built yet`,
  );
  assert.match(
    lines[range.key],
    /^\s+config: \|\s*$/,
    'the "config" input must be written "config: |"',
  );
  const block = lines.slice(range.key + 1, range.blockEnd);
  assert.equal(
    block[0]?.trim(),
    'paths-ignore:',
    'the "config" block must start with "paths-ignore:"',
  );
  const blockIndent = indentOf(block[0]);
  return block.slice(1).map((line) => {
    const match = /^(\s*)- "([^"]+)"\s*$/.exec(line);
    assert.ok(
      match && match[1].length > blockIndent,
      `"config" holds a line that is not an indented - "<pattern>" entry: ${line.trim()}`,
    );
    return match[2];
  });
}

/**
 * Hides the part of a `github/codeql-action` `uses:` line that a Renovate bump rewrites, `@<40-hex SHA> # v<version>`,
 * and nothing else: the action name, the line's indent and every other line stay as they are.
 *
 * @param {string} line one workflow line.
 * @returns {string} the line with the SHA and version replaced by placeholders, or the line unchanged when it is
 *   not a pinned `github/codeql-action` step.
 */
const maskCodeqlPin = (line) =>
  line.replace(
    /^(\s*- uses: github\/codeql-action\/[\w-]+)@[0-9a-f]{40} # v\S+$/,
    '$1@<sha> # v<version>',
  );

/**
 * Checkable rule 1: where two versions of the workflow differ, ignoring the init step's `config` block with its
 * comment line and the masked pin part of the `github/codeql-action` lines.
 *
 * @param {string} baseText the workflow on the default branch.
 * @param {string} headText the workflow on this branch.
 * @returns {string | null} a description of the first difference, or null when there is none.
 * @throws {assert.AssertionError} when the head workflow has no `config` input yet.
 */
function differenceOutsideConfig(baseText, headText) {
  /** The lines without the init step's config block and the single comment line above it, pins masked. */
  const normalise = (text) => {
    const lines = text.split('\n');
    const range = configRange(lines);
    const kept = range ? [...lines.slice(0, range.comment), ...lines.slice(range.blockEnd)] : lines;
    return kept.map(maskCodeqlPin);
  };
  assert.ok(
    configRange(headText.split('\n')),
    'the init step has no "config" input: INFRA-23 is not built yet',
  );
  const before = normalise(baseText);
  const after = normalise(headText);
  const first = before.findIndex((line, i) => line !== after[i]);
  if (first === -1 && before.length === after.length) return null;
  return `near: ${after[Math.max(first, 0)] ?? '(end of file)'}`;
}

/**
 * Scenario 5's pin check: the init and analyze steps are each pinned to a full 40-hex commit SHA, and to the
 * same one. The SHA itself is not fixed here: Renovate bumps it in its own PRs.
 *
 * @param {string} text the workflow text.
 * @returns {string} the shared SHA.
 * @throws {assert.AssertionError} when a step is not pinned to a full SHA or the two SHAs differ.
 */
function assertPinnedToSameSha(text) {
  const lines = text.split('\n');
  const shas = ['init', 'analyze'].map((action) => {
    const step = lines[stepRange(lines, `github/codeql-action/${action}`).start];
    const match = /@([0-9a-f]{40})(?:\s|$)/.exec(step);
    assert.ok(
      match,
      `github/codeql-action/${action} is not pinned to a full 40-character commit SHA`,
    );
    return match[1];
  });
  assert.equal(
    shas[0],
    shas[1],
    'github/codeql-action/init and /analyze are pinned to different SHAs',
  );
  return shas[0];
}

/**
 * The matrix check: the `language` list is exactly `[actions, javascript-typescript]`, in any order.
 *
 * @param {string} text the workflow text.
 * @returns {void}
 * @throws {assert.AssertionError} when there is no inline `language: [...]` list or it holds other languages.
 */
function assertMatrixLanguages(text) {
  const matrix = /^\s*language:\s*\[([^\]]*)\]\s*$/m.exec(text);
  assert.ok(matrix, `${WORKFLOW} has no inline "language: [...]" matrix`);
  assert.deepEqual(
    matrix[1]
      .split(',')
      .map((language) => language.trim())
      .sort(),
    ['actions', 'javascript-typescript'],
  );
}

/**
 * The INFRA-26 "INFRA-23 workflow rule": what `codeql.yml` must look like, judged on the text given and nothing
 * else. It reads no other file and no other ref, so a later branch that edits the workflow outside the init
 * step's `config` block (a new cron, a new step, a Renovate bump of the pins) still passes, while any change that
 * weakens an INFRA-23 promise fails.
 *
 * @param {string} text the workflow text.
 * @returns {void}
 * @throws {assert.AssertionError} naming, in double quotes, each missing pattern, or the other promise broken.
 */
function checkWorkflowRule(text) {
  const lines = text.split('\n');
  const list = readExclusionList(text);
  const missing = EXPECTED_PATTERNS.filter((pattern) => !list.includes(pattern));
  assert.deepEqual(
    missing,
    [],
    `the "paths-ignore" list is missing ${missing.map((pattern) => `"${pattern}"`).join(', ')}`,
  );
  assert.deepEqual(
    list,
    EXPECTED_PATTERNS,
    'the list is not the seven patterns the story fixes, in order',
  );

  const range = configRange(lines);
  assert.match(
    lines[range.comment] ?? '',
    /^\s*#.*INFRA-23.*D49|^\s*#.*D49.*INFRA-23/,
    'the line above "config" is not a comment naming INFRA-23 and D49',
  );

  const init = stepRange(lines, 'github/codeql-action/init');
  const initText = lines.slice(init.start, init.end).join('\n');
  assert.match(
    initText,
    /^\s+languages: \$\{\{ matrix\.language \}\}\s*$/m,
    'the init step no longer has "languages: ${{ matrix.language }}"',
  );
  assert.match(
    initText,
    /^\s+build-mode: none\s*$/m,
    'the init step no longer has "build-mode: none"',
  );
  assert.match(
    initText,
    /^\s+queries: security-extended\s*$/m,
    'the init step no longer has "queries: security-extended"',
  );

  assertPinnedToSameSha(text);
  assertMatrixLanguages(text);
}

/**
 * The INFRA-26 "INFRA-23 package.json rule": the root manifest's `test:infra-static` script still runs the
 * INFRA-23 entry. It compares the script with nothing, so other entries may sit beside it, and it does not look at
 * dependencies (other stories may add them).
 *
 * @param {string} packageJsonText the root `package.json` text.
 * @returns {void}
 * @throws {assert.AssertionError} naming the entry when the script is missing or does not run it.
 */
function checkPackageRule(packageJsonText) {
  const script = JSON.parse(packageJsonText).scripts?.['test:infra-static'];
  assert.equal(typeof script, 'string', 'package.json has no test:infra-static script');
  assert.ok(
    script.includes(INFRA_23_SCRIPT_ENTRY),
    `test:infra-static does not run ${INFRA_23_SCRIPT_ENTRY}`,
  );
}

/**
 * Every static import specifier of a module text: `import ... from 'x'`, `import 'x'` and `export ... from 'x'`,
 * only where the statement starts a line (so a comment or a string that mentions an import is not read).
 *
 * @param {string} text module source.
 * @returns {string[]} the specifiers, in file order.
 */
function staticImportSpecifiers(text) {
  const statement =
    /^[ \t]*(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"\n]+)\1|^[ \t]*import\s*(['"])([^'"\n]+)\3/gm;
  return [...text.matchAll(statement)].map((match) => match[2] ?? match[4]);
}

/**
 * The INFRA-26 "INFRA-23 dependency rule": the test file needs no package outside Node. Every static import
 * specifier starts with `node:`, or is relative and resolves to a path under `tests/infra/` (a sibling helper).
 * This is how "INFRA-23 added no dependency" is checked as an end state instead of as a diff.
 *
 * @param {string} text the INFRA-23 test file text.
 * @returns {void}
 * @throws {assert.AssertionError} naming the first specifier that is a package or leaves `tests/infra/`.
 */
function checkImportsRule(text) {
  const specifiers = staticImportSpecifiers(text);
  assert.ok(specifiers.length > 0, 'found no static import: the check proves nothing');
  const folder = join(ROOT, 'tests', 'infra');
  for (const specifier of specifiers) {
    if (specifier.startsWith('node:')) continue;
    assert.ok(
      specifier.startsWith('./') || specifier.startsWith('../'),
      `import "${specifier}" is a package beyond Node built-ins`,
    );
    const fromFolder = relative(folder, resolve(folder, specifier));
    assert.ok(
      !fromFolder.startsWith('..') && !isAbsolute(fromFolder),
      `import "${specifier}" leaves tests/infra/, so it is not a sibling helper`,
    );
  }
}

/** The workflow on this branch, as text. */
const workflowText = () => readFileSync(join(ROOT, WORKFLOW), 'utf8');

/** The exclusion list of the workflow on this branch. */
const exclusionList = () => readExclusionList(workflowText());

/**
 * A file as it is on the default branch, read from git (full history is checked out in CI; locally the
 * remote-tracking ref is used, then the local branch).
 *
 * @param {string} path repository-relative path.
 * @returns {string} the file text.
 * @throws {assert.AssertionError} when neither ref can be read.
 */
function fileOnMain(path) {
  for (const ref of ['origin/main', 'main']) {
    try {
      return execFileSync('git', ['-C', ROOT, 'show', `${ref}:${path}`], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      // try the next ref
    }
  }
  return assert.fail(
    `cannot read ${path} from origin/main or main: fetch the default branch first`,
  );
}

/** Tracked files under the given paths, from git (never from a directory walk, so untracked files do not count). */
function trackedFiles(...paths) {
  return execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--', ...paths], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
}

// ---------------------------------------------------------------------------------------------------

describe('@INFRA-23 The glob matcher applies CodeQL rules (@unit)', () => {
  test('@INFRA-23 matcher self-test: known paths, in and out', () => {
    const cases = [
      ['tests/**', 'tests/infra/a.mjs', true],
      ['tests/**', 'apps/tests/a.ts', false],
      ['tests/**', 'mytests/a.ts', false],
      ['**/*.test.*', 'a.test.ts', true],
      ['**/*.test.*', 'x/y/a.test.ts', true],
      ['**/*.test.*', 'x/test-clock.ts', false],
      ['**/*.test.*', 'x/a.testing.ts', false],
      ['**/__fixtures__/**', 'packages/db/src/__fixtures__/leaky-tables.ts', true],
      ['**/__fixtures__/**', 'packages/db/src/fixtures/a.ts', false],
      ['*.ts', 'server.ts', true],
      ['*.ts', 'apps/api/src/server.ts', false],
      ['*', 'apps/api/src/server.ts', true],
      ['**', '.github/workflows/codeql.yml', true],
      ['apps/**', 'apps/api/src/server.ts', true],
      ['apps/**', 'packages/db/src/schema/tickets.ts', false],
      ['.github/**', '.github/CODEOWNERS', true],
      ['a?.ts', 'ab.ts', false],
      ['a?.ts', 'a?.ts', true],
      ['[x].ts', 'x.ts', false],
      ['[x].ts', '[x].ts', true],
      ['a+b/*.ts', 'a+b/c.ts', true],
      ['a+b/*.ts', 'aab/c.ts', false],
    ];
    for (const [pattern, path, expected] of cases) {
      assert.equal(patternExcludes(pattern, path), expected, `"${pattern}" on ${path}`);
    }
    for (const pattern of ['a**/b', '**a', 'a/**b', 'a/b**']) {
      assert.throws(() => patternExcludes(pattern, 'a/b'), /must stand alone/, pattern);
    }
    // The seven patterns the story fixes pass the exclusion check, so the check does not refuse everything.
    assert.doesNotThrow(() => checkExclusionList(EXPECTED_PATTERNS));
  });
});

describe('@INFRA-23 Test files and fixtures are left out of the scan (@unit)', () => {
  const rows = [
    'tests/infra/INFRA-02a.stack.test.mjs',
    'tests/infra/lib/infra-21.mjs',
    'tests/infra/fixtures/INFRA-14a/workflows/good-pr-policy.yml',
    'e2e/src/smoke.test.ts',
    'apps/api/src/routes/tickets.routes.test.ts',
    'apps/api/src/routes/tickets.integration.test.ts',
    'packages/db/src/schema/tickets.spec.ts',
    'packages/db/src/__fixtures__/leaky-tables.ts',
    'packages/eslint-config/fixtures/lint-text.fixture.ts',
    'packages/testing/src/clock.test.ts',
  ];
  for (const path of rows) {
    test(`@INFRA-23 Test files and fixtures are left out of the scan: ${path}`, () => {
      assert.ok(listExcludes(exclusionList(), path), `the list does not exclude ${path}`);
    });
  }
});

describe('@INFRA-23 Product code and tooling stay in the scan (@unit @security)', () => {
  const rows = [
    'apps/api/src/server.ts',
    'apps/web/src/app/page.tsx',
    'apps/worker/src/jobs/email/send-email.job.ts',
    'packages/services/src/tickets/create-ticket.ts',
    'packages/db/src/schema/tickets.ts',
    'packages/testing/src/containers/stack.ts',
    'scripts/worktree-bootstrap.mjs',
    'scripts/merge-gate.sh',
    'evals/src/run.ts',
    'apps/api/src/test-clock.ts',
  ];
  for (const path of rows) {
    test(`@INFRA-23 Product code and tooling stay in the scan: ${path}`, () => {
      const list = exclusionList();
      assert.ok(
        list.length > 0,
        'the exclusion list is empty, so this check would pass for any path',
      );
      assert.ok(!listExcludes(list, path), `the list excludes ${path}`);
    });
  }
});

describe('@INFRA-23 Every workflow is still scanned by the actions language (@unit @security)', () => {
  test('@INFRA-23 Every workflow is still scanned by the actions language', () => {
    const text = workflowText();
    const matrix = /^\s*language:\s*\[([^\]]*)\]\s*$/m.exec(text);
    assert.ok(matrix, `${WORKFLOW} has no inline "language: [...]" matrix`);
    assert.deepEqual(
      matrix[1]
        .split(',')
        .map((language) => language.trim())
        .sort(),
      ['actions', 'javascript-typescript'],
    );
    const list = readExclusionList(text);
    assert.ok(
      list.length > 0,
      'the exclusion list is empty, so this check would pass for any path',
    );
    for (const path of [
      '.github/workflows/codeql.yml',
      '.github/workflows/verify.yml',
      '.github/CODEOWNERS',
    ]) {
      assert.ok(!listExcludes(list, path), `the list excludes ${path}`);
    }
  });
});

describe('@INFRA-23 A pattern that would hide product code, tooling or workflows is refused (@unit @security)', () => {
  for (const pattern of [
    '**',
    '*',
    'apps/**',
    'packages/**',
    'scripts/**',
    '.github/**',
    '**/*.ts',
  ]) {
    test(`@INFRA-23 A pattern that would hide product code, tooling or workflows is refused: ${pattern}`, () => {
      assert.throws(
        () => checkExclusionList([pattern]),
        (error) => error instanceof Error && error.message.includes(`"${pattern}"`),
      );
    });
  }
});

describe('@INFRA-23 The workflow hands the list to CodeQL and changes nothing else about the scan (@unit)', () => {
  test('@INFRA-23 The workflow hands the list to CodeQL and changes nothing else about the scan', () => {
    const text = workflowText();
    const lines = text.split('\n');
    const list = readExclusionList(text);
    assert.deepEqual(
      list,
      EXPECTED_PATTERNS,
      'the list is not the seven patterns the story fixes, in order',
    );

    const range = configRange(lines);
    assert.match(
      lines[range.comment],
      /^\s*#.*INFRA-23.*D49|^\s*#.*D49.*INFRA-23/,
      'the line above "config" is not a comment naming INFRA-23 and D49',
    );

    const init = stepRange(lines, 'github/codeql-action/init');
    const initText = lines.slice(init.start, init.end).join('\n');
    assert.match(initText, /^\s+languages: \$\{\{ matrix\.language \}\}\s*$/m);
    assert.match(initText, /^\s+build-mode: none\s*$/m);
    assert.match(initText, /^\s+queries: security-extended\s*$/m);

    assertPinnedToSameSha(text);
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rules 1 to 4

describe('@INFRA-23 Checkable rules (@unit @security)', () => {
  test('@INFRA-23 rule: only the config input and its comment line change in the workflow', () => {
    const difference = differenceOutsideConfig(fileOnMain(WORKFLOW), workflowText());
    assert.equal(
      difference,
      null,
      `${WORKFLOW} differs from main outside the config block, its comment and the codeql-action pin SHAs, ${difference}`,
    );
  });

  test('@INFRA-23 rule: package.json only gains the INFRA-23 test entry and no dependency', () => {
    const head = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    const base = JSON.parse(fileOnMain('package.json'));
    const withoutEntry = (script) => script.replace(` ${INFRA_23_SCRIPT_ENTRY}`, '');
    const headScript = head.scripts['test:infra-static'];
    assert.equal(typeof headScript, 'string', 'package.json has no test:infra-static script');
    assert.ok(
      headScript.includes(INFRA_23_SCRIPT_ENTRY),
      `test:infra-static does not run ${INFRA_23_SCRIPT_ENTRY}`,
    );
    assert.equal(
      withoutEntry(headScript),
      withoutEntry(base.scripts['test:infra-static']),
      'test:infra-static changed in more than the INFRA-23 entry',
    );
    const rest = (manifest) => ({
      ...manifest,
      scripts: { ...manifest.scripts, 'test:infra-static': undefined },
    });
    assert.deepEqual(rest(head), rest(base), 'package.json changed outside test:infra-static');
  });

  test('@INFRA-23 rule: no pattern matches a file in scripts or the workflows folder', () => {
    const list = exclusionList();
    assert.doesNotThrow(() => checkExclusionList(list));
    const files = [...trackedFiles('scripts'), ...trackedFiles('.github/workflows')];
    assert.ok(
      files.length > 5,
      `git ls-files returned only ${files.length} files: the check proves nothing`,
    );
    const hidden = files.filter((file) => listExcludes(list, file));
    assert.deepEqual(hidden, [], `the list hides tooling or workflow files: ${hidden.join(', ')}`);
  });

  test('@INFRA-23 rule: no tracked non-test source file under apps or packages is excluded', () => {
    const list = exclusionList();
    const sourceExtension = /\.(?:ts|tsx|js|mjs|cjs)$/;
    const isTestByName = (file) => {
      const name = file.slice(file.lastIndexOf('/') + 1);
      return (
        /\.test\./.test(name) ||
        /\.spec\./.test(name) ||
        /\.fixture\./.test(name) ||
        file.split('/').some((part) => part === '__tests__' || part === '__fixtures__')
      );
    };
    const source = [...trackedFiles('apps'), ...trackedFiles('packages')].filter(
      (file) => sourceExtension.test(file) && !isTestByName(file),
    );
    assert.ok(
      source.length > 20,
      `only ${source.length} source files found: the check proves nothing`,
    );
    const hidden = source.filter((file) => listExcludes(list, file));
    assert.deepEqual(hidden, [], `the list hides product source files: ${hidden.join(', ')}`);
  });
});

// ---------------------------------------------------------------------------------------------------
// Self-tests of the pin masking and the pin check, on in-memory text (nothing committed as a fixture)

describe('@INFRA-23 Pin handling is tried on in-memory workflows (@unit)', () => {
  const NEW_SHA = 'a'.repeat(40);
  /** The workflow on this branch, then the same text as a Renovate bump would leave it. */
  const bumped = () =>
    workflowText().replace(
      /(github\/codeql-action\/[\w-]+)@[0-9a-f]{40} # v\S+/g,
      `$1@${NEW_SHA} # v9.9.9`,
    );

  test('@INFRA-23 pin self-test: a bump of both pins passes scenario 5 and rule 1', () => {
    const text = bumped();
    assert.notEqual(text, workflowText(), 'the bump changed nothing: the self-test proves nothing');
    assert.equal(assertPinnedToSameSha(text), NEW_SHA);
    assert.equal(differenceOutsideConfig(workflowText(), text), null);
  });

  test('@INFRA-23 pin self-test: a mismatched, short or tag-only pin fails scenario 5', () => {
    const text = workflowText();
    const init = /(github\/codeql-action\/init)@[0-9a-f]{40}/;
    assert.throws(
      () => assertPinnedToSameSha(text.replace(init, `$1@${NEW_SHA}`)),
      /pinned to different SHAs/,
    );
    assert.throws(
      () => assertPinnedToSameSha(text.replace(init, `$1@${'a'.repeat(39)}`)),
      /full 40-character commit SHA/,
    );
    assert.throws(
      () => assertPinnedToSameSha(text.replace(init, '$1@v4')),
      /full 40-character commit SHA/,
    );
  });

  test('@INFRA-23 pin self-test: masking hides nothing but the pin SHA and version', () => {
    const base = workflowText();
    const mutations = {
      'a changed queries line': base.replace('queries: security-extended', 'queries: default'),
      'a changed build-mode line': base.replace('build-mode: none', 'build-mode: autobuild'),
      'a changed action name': base.replace(
        'github/codeql-action/analyze@',
        'github/codeql-action/upload-sarif@',
      ),
      'a tag instead of a SHA': base.replace(
        /(github\/codeql-action\/init)@[0-9a-f]{40} # v\S+/,
        '$1@v4',
      ),
      'another action re-pinned': base.replace(/(actions\/checkout)@[0-9a-f]{40}/, `$1@${NEW_SHA}`),
      'a line added': `${base.trimEnd()}\n# extra\n`,
    };
    for (const [name, text] of Object.entries(mutations)) {
      assert.notEqual(
        text,
        base,
        `mutation "${name}" changed nothing: the self-test proves nothing`,
      );
      assert.notEqual(differenceOutsideConfig(base, text), null, `rule 1 did not notice ${name}`);
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// INFRA-26: the INFRA-23 rules judge the end state of the text given. Every variant below is built in memory
// from the real files, so nothing is written and nothing is compared with another ref (docs/stories/INFRA-26.md).

/**
 * A full SHA that differs from every pin in the text: `a` repeated 40 times, or `b` if a later bump already
 * landed on that value, so a variant can never be the unchanged text.
 *
 * @param {string} text the workflow text.
 * @returns {string} 40 hex characters not present in the text.
 */
const anotherSha = (text) => (text.includes('a'.repeat(40)) ? 'b' : 'a').repeat(40);

/**
 * Applies one edit to a text and refuses an edit that changed nothing, so a variant cannot silently be the
 * unchanged file (which would make a "still fails" test pass for the wrong reason).
 *
 * @param {string} text the text to edit.
 * @param {string | RegExp} from what to find.
 * @param {string | ((match: string, ...groups: string[]) => string)} to the replacement.
 * @returns {string} the edited text.
 * @throws {assert.AssertionError} when the edit left the text unchanged.
 */
function edit(text, from, to) {
  const next = text.replace(from, to);
  assert.notEqual(next, text, `the edit ${String(from)} changed nothing: the test proves nothing`);
  return next;
}

/**
 * Asserts that a rule fails as an assertion (not as a crash such as a TypeError) with a message that matches.
 *
 * @param {() => void} run the rule applied to a variant.
 * @param {RegExp | string} expected a pattern, or a substring, the failure message must contain.
 * @returns {void}
 */
function assertRuleFails(run, expected) {
  assert.throws(run, (error) => {
    assert.ok(
      error instanceof assert.AssertionError,
      `the rule crashed instead of failing: ${error}`,
    );
    const found =
      typeof expected === 'string'
        ? error.message.includes(expected)
        : expected.test(error.message);
    assert.ok(found, `the rule failed for another reason: ${error.message}`);
    return true;
  });
}

describe('@INFRA-26 A branch that adds a second test:infra-static entry still passes (@unit)', () => {
  test('@INFRA-26 A branch that adds a second test:infra-static entry still passes', () => {
    const real = readFileSync(join(ROOT, 'package.json'), 'utf8');
    const second = 'tests/infra/INFRA-25.*.test.mjs';
    const text = edit(real, INFRA_23_SCRIPT_ENTRY, `${INFRA_23_SCRIPT_ENTRY} ${second}`);
    const script = JSON.parse(text).scripts['test:infra-static'];
    assert.ok(
      script.indexOf(second) > script.indexOf(INFRA_23_SCRIPT_ENTRY),
      'the second entry is not after the INFRA-23 entry: the variant is wrong',
    );
    assert.doesNotThrow(() => checkPackageRule(text));
  });
});

describe('@INFRA-26 A paths-ignore block that loses a pattern fails (@unit @security)', () => {
  for (const pattern of EXPECTED_PATTERNS) {
    test(`@INFRA-26 A paths-ignore block that loses a pattern fails: ${pattern}`, () => {
      const real = workflowText();
      const lines = real.split('\n');
      const kept = lines.filter((line) => line.trim() !== `- "${pattern}"`);
      assert.equal(kept.length, lines.length - 1, `expected one "${pattern}" line to remove`);
      assertRuleFails(() => checkWorkflowRule(kept.join('\n')), `missing "${pattern}"`);
    });
  }
});

describe('@INFRA-26 A later change to codeql.yml outside the config block still passes (@unit)', () => {
  test('@INFRA-26 A later change to codeql.yml outside the config block still passes', () => {
    const real = workflowText();
    assert.doesNotThrow(() => checkWorkflowRule(real), 'the real workflow must pass first');
    // The new cron differs from the current one, whatever a later branch has set it to.
    let text = edit(real, /cron: '([^']*)'/, (_match, cron) =>
      cron === '15 2 * * 3' ? "cron: '45 6 * * 2'" : "cron: '15 2 * * 3'",
    );
    text = edit(
      text,
      /(github\/codeql-action\/[\w-]+)@[0-9a-f]{40} # v\S+/g,
      (_match, action) => `${action}@${anotherSha(real)} # v9.9.9`,
    );
    text = edit(
      text,
      /^( *)- uses: github\/codeql-action\/init@/m,
      (match, indent) => `${indent}- name: Extra step\n${indent}  run: echo extra\n\n${match}`,
    );
    assert.doesNotThrow(() => checkWorkflowRule(text));
  });
});

describe('@INFRA-26 A workflow that breaks an INFRA-23 promise still fails (@unit @security)', () => {
  const rows = [
    [
      'the init and analyze steps pinned to two different SHAs',
      (text) =>
        edit(
          text,
          /(codeql-action\/init)@[0-9a-f]{40}/,
          (_m, step) => `${step}@${anotherSha(text)}`,
        ),
      /pinned to different SHAs/,
    ],
    [
      'the init step pinned to a tag instead of a full SHA',
      (text) => edit(text, /(codeql-action\/init)@[0-9a-f]{40} # v\S+/, (_m, step) => `${step}@v4`),
      /full 40-character commit SHA/,
    ],
    [
      '"queries: security-extended" changed to "queries: default"',
      (text) => edit(text, 'queries: security-extended', 'queries: default'),
      /no longer has "queries: security-extended"/,
    ],
    [
      '"build-mode: none" changed to "build-mode: autobuild"',
      (text) => edit(text, 'build-mode: none', 'build-mode: autobuild'),
      /no longer has "build-mode: none"/,
    ],
    [
      'an extra key "paths:" added to the config block',
      (text) =>
        edit(
          text,
          '              - "**/*.fixture.*"',
          '              - "**/*.fixture.*"\n            paths:\n              - "apps/**"',
        ),
      /not an indented - "<pattern>" entry/,
    ],
    [
      'the comment line above "config" no longer naming INFRA-23 and D49',
      (text) => edit(text, '# INFRA-23 (decision D49): test files', '# Test files'),
      /not a comment naming INFRA-23 and D49/,
    ],
  ];
  for (const [change, makeVariant, reason] of rows) {
    test(`@INFRA-26 A workflow that breaks an INFRA-23 promise still fails: ${change}`, () => {
      assertRuleFails(() => checkWorkflowRule(makeVariant(workflowText())), reason);
    });
  }
});

describe('@INFRA-26 A package.json that drops the INFRA-23 entry fails (@unit @security)', () => {
  test('@INFRA-26 A package.json that drops the INFRA-23 entry fails', () => {
    const real = readFileSync(join(ROOT, 'package.json'), 'utf8');
    assert.doesNotThrow(() => checkPackageRule(real), 'the real package.json must pass first');
    const text = edit(real, ` ${INFRA_23_SCRIPT_ENTRY}`, '');
    assertRuleFails(() => checkPackageRule(text), INFRA_23_SCRIPT_ENTRY);
  });
});

describe('@INFRA-26 A test file that needs a package beyond Node built-ins fails (@unit)', () => {
  const rows = [
    ["import YAML from 'yaml';", 'yaml'],
    ["import { z } from 'zod';", 'zod'],
    ["import x from '../../package.json';", '../../package.json'],
  ];
  for (const [line, specifier] of rows) {
    test(`@INFRA-26 A test file that needs a package beyond Node built-ins fails: the line ${line} added`, () => {
      const real = readFileSync(join(ROOT, SELF), 'utf8');
      assert.doesNotThrow(() => checkImportsRule(real), 'the real test file must pass first');
      assertRuleFails(() => checkImportsRule(`${real}\n${line}\n`), `"${specifier}"`);
    });
  }
});
