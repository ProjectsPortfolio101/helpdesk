// INFRA-14f behaviour tests (@unit, most also @security): the docs-only rule of the PR policy check reads
// NUL-separated names, treats only a plain path as clean, and prints the first offending path
// percent-encoded (docs/stories/INFRA-14f.md, issue #293). Scenarios 1 to 5 are here; scenario 6 and the
// workflow rules are in INFRA-14f.static.test.mjs and the smokes.
// Needs node and git only: no network, no GitHub, no Docker. Run: node --test tests/infra/INFRA-14f.policy.test.mjs
//
// THE INTERFACE THE DEVELOPER BUILDS (the tests are the contract; it replaces the 14e docs-only inputs)
// ----------------------------------------------------------------------------------------------------
//   checkPr({ title, body, head, policy, changedNames }) -> the 14a result shape
//     changedNames  string[], every changed name once (a rename is two names), in git order. Read only for a
//                   docs-only candidate head. For a candidate, anything but an array of strings throws an
//                   Error whose message contains "the changed-file names must be a list of strings".
//     The first name that is not a clean path, or is neither a docsOnlyExempt.files entry nor under a
//     docsOnlyExempt.folders prefix, gives violation "exempt-branch-touches-code", whose line is
//       - exempt-branch-touches-code: <fixed text> "<percent-encoded path>"
//     An empty list passes. "file-list-truncated" stays in RULE_IDS and is never emitted.
//   isCleanPath(path) -> boolean, and a percent-encoder (any export whose name contains "encode"), both exported.
//   CLI `check`: PR_CHANGED_NAMES_PATH names a file of NUL-terminated UTF-8 names. PR_CHANGED_FILES_TOTAL and
//     PR_CHANGED_ENTRIES_PATH are no longer read. loadPolicy refuses a docsOnlyExempt.folders entry without "/".
//
// Rule of the tests: a failure means missing behaviour. Every test reads the real policy file, and each
// outline row runs through the real function or the real CLI, so a test that would pass with the feature
// deleted does not exist here.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const POLICY_PATH = join(ROOT, '.github', 'pr-policy.json');
const FIXTURES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14f');
const FIXTURES_14A = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14a');
const RULE = 'exempt-branch-touches-code';
const USAGE_TEXT = 'the changed-file names must be a list of strings';

/** Imports the script on first use, so a missing file fails each test with its own clear error. */
let scriptModule;
const loadScript = () => (scriptModule ??= import(pathToFileURL(SCRIPT).href));

/** The real policy file, after requiring the docs-only key exactly as 14e defined it and 14f keeps it. */
function loadPolicy() {
  const policy = JSON.parse(readFileSync(POLICY_PATH, 'utf8'));
  assert.deepEqual(
    policy.docsOnlyExempt,
    { headPrefixes: ['docs/', 'design/'], files: ['CHANGELOG.md'], folders: ['docs/'] },
    '.github/pr-policy.json no longer holds docsOnlyExempt as the story expects',
  );
  return policy;
}

const bareBody = () => readFileSync(join(FIXTURES, 'bodies', 'bare.md'), 'utf8');
const completeBody = () => readFileSync(join(FIXTURES_14A, 'bodies', 'complete.md'), 'utf8');
const rulesOf = (result) => result.violations.map((v) => v.rule);
const lineCount = (text) => text.split('\n').length;

/** A name for a test title: JSON, with invisible characters (DEL, C1 controls, U+2028) written as escapes. */
const show = (text) =>
  JSON.stringify(text).replace(
    /[\u007f-\u009f\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );

/** The text of the `- exempt-branch-touches-code: ...` line of a result message, or undefined. */
const ruleLine = (text) => text.split('\n').find((l) => l.startsWith(`- ${RULE}:`));

/** Independent reference for the percent-encoder: UTF-8 bytes of every char outside A-Za-z0-9._/- . */
const SAFE = /[A-Za-z0-9._/-]/;
const encodeReference = (text) =>
  [...text]
    .map((ch) =>
      SAFE.test(ch)
        ? ch
        : [...Buffer.from(ch, 'utf8')]
            .map((b) => `%${b.toString(16).toUpperCase().padStart(2, '0')}`)
            .join(''),
    )
    .join('');

/** Calls checkPr for a docs-only candidate with the given names. */
async function judge(names, head = 'docs/changelog-x') {
  const { checkPr } = await loadScript();
  return checkPr({
    title: 'Update the changelog',
    head,
    body: bareBody(),
    policy: loadPolicy(),
    changedNames: names,
  });
}

/** Asserts a failing result names `shown` on its exempt-branch-touches-code line, in double quotes at the end. */
function assertNamesPath(result, shown) {
  assert.equal(result.passed, false, result.message);
  assert.ok(rulesOf(result).includes(RULE), `rule ${RULE} missing, got: ${result.message}`);
  const line = ruleLine(result.message);
  assert.ok(line, `no line starts with "- ${RULE}:" in:\n${result.message}`);
  assert.ok(
    line.endsWith(` "${shown}"`),
    `the line must end with the percent-encoded path "${shown}" in double quotes, got: ${line}`,
  );
}

/** Runs the CLI as the workflow would: PATH plus the given variables only, in a directory outside the repo. */
function runCli(env, cwd, command = 'check') {
  assert.ok(existsSync(SCRIPT), 'scripts/pr-policy.mjs does not exist yet');
  const run = spawnSync(process.execPath, [SCRIPT, command], {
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
  const dir = mkdtempSync(join(tmpdir(), 'infra-14f-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Writes `bytes` as the names file in a temp directory and runs `check`.
 *
 * @param {Uint8Array | null} bytes the file content; null means the file is not written.
 * @param {{ head?: string, env?: Record<string, string>, policyPath?: string, body?: string, title?: string, legacy?: boolean }} [options]
 *   `env` is merged last, so it can replace or add variables (a key set to undefined is dropped).
 */
function runCheck(
  bytes,
  { head = 'docs/changelog-x', env = {}, policyPath, body, title, legacy = false } = {},
) {
  return inTempDir((dir) => {
    const namesPath = join(dir, 'names.bin');
    if (bytes !== null) writeFileSync(namesPath, bytes);
    // With `legacy`, the 14e pair is set too, valid for a docs-only PR. A script that still read them would
    // pass the bad-input rows, so those rows fail until the script reads PR_CHANGED_NAMES_PATH instead.
    const oldEntries = join(dir, 'entries.jsonl');
    if (legacy) {
      writeFileSync(oldEntries, `${JSON.stringify({ name: 'CHANGELOG.md', previous: null })}\n`);
    }
    const merged = {
      ...(legacy ? { PR_CHANGED_FILES_TOTAL: '1', PR_CHANGED_ENTRIES_PATH: oldEntries } : {}),
      PR_TITLE: title ?? 'Update the changelog',
      PR_BODY: body ?? bareBody(),
      PR_HEAD_REF: head,
      ...(bytes === null ? {} : { PR_CHANGED_NAMES_PATH: namesPath }),
      ...(policyPath ? { PR_POLICY_PATH: policyPath } : {}),
      ...env,
    };
    for (const key of Object.keys(merged)) if (merged[key] === undefined) delete merged[key];
    return runCli(merged, dir);
  });
}

/** NUL-terminated names as the workflow's git writes them. */
const nulList = (...names) => Buffer.from(names.map((n) => `${n}\0`).join(''), 'utf8');

// ---------------------------------------------------------------------------------------------------
// Scenario 1
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f A changed name with a dot, empty or parent segment, a backslash or a control character is never docs-only (@unit @security)', () => {
  /** @type {Array<[string, string]>} name, shown (the story's Examples table, every row) */
  const rows = [
    ['docs/../apps/web/page.tsx', 'docs/../apps/web/page.tsx'],
    ['docs/./notes.md', 'docs/./notes.md'],
    ['docs//notes.md', 'docs//notes.md'],
    ['docs/notes/', 'docs/notes/'],
    ['/docs/notes.md', '/docs/notes.md'],
    ['docs\\..\\apps\\x', 'docs%5C..%5Capps%5Cx'],
    ['docs/a\tb.md', 'docs/a%09b.md'],
    ['docs/a\x7Fb.md', 'docs/a%7Fb.md'],
    ['docs/a\u0085b.md', 'docs/a%C2%85b.md'],
  ];

  for (const [name, shown] of rows) {
    test(`@INFRA-14f A changed name with a dot, empty or parent segment, a backslash or a control character is never docs-only: name ${show(name)}, shown "${shown}"`, async () => {
      const result = await judge([name]);
      assertNamesPath(result, shown);
    });
  }
});

// ---------------------------------------------------------------------------------------------------
// Scenario 2
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f A name that only looks odd is still docs-only (@unit)', () => {
  const rows = ['docs/.hidden.md', 'docs/..notes.md', 'docs/a...b.md', 'docs/guide-é.md'];

  for (const name of rows) {
    test(`@INFRA-14f A name that only looks odd is still docs-only: name ${show(name)}`, async () => {
      const result = await judge([name]);
      assert.deepEqual(result.violations, []);
      assert.equal(result.passed, true, result.message);
      assert.ok(
        result.message.includes('exempt because of the prefix "docs/"'),
        `message must say it, got: ${result.message}`,
      );
    });
  }
});

// ---------------------------------------------------------------------------------------------------
// Scenario 3
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f The first offending path is printed percent-encoded (@unit @security)', () => {
  /** @type {Array<[string, string]>} name, shown (every row of the story's Examples table) */
  const rows = [
    ['scripts/pr-policy.mjs', 'scripts/pr-policy.mjs'],
    ['apps/x\n::warning::y', 'apps/x%0A%3A%3Awarning%3A%3Ay'],
    ['apps/x::warning::y', 'apps/x%3A%3Awarning%3A%3Ay'],
    ['apps/a\u2028b.ts', 'apps/a%E2%80%A8b.ts'],
    ['apps/é.ts', 'apps/%C3%A9.ts'],
    ['apps/a b.ts', 'apps/a%20b.ts'],
    ['apps/100%.ts', 'apps/100%25.ts'],
    ['apps/\u{1F600}.ts', 'apps/%F0%9F%98%80.ts'],
  ];

  for (const [name, shown] of rows) {
    test(`@INFRA-14f The first offending path is printed percent-encoded: name ${show(name)}, shown "${shown}"`, async () => {
      assert.equal(
        encodeReference(name),
        shown,
        'the story row disagrees with the reference encoder',
      );
      const result = await judge(['docs/ok.md', name]);
      assertNamesPath(result, shown);
      const out = result.message;
      assert.ok(
        !out.split('\n').some((line) => line.startsWith('::')),
        `a line starts with "::":\n${out}`,
      );
      // The fixed format is one header line and one rule line; the path adds no line feed of its own.
      assert.equal(lineCount(out), 2, `the output must hold exactly two lines, got:\n${out}`);
      assert.ok(out.startsWith('pr-policy: failed, 1 rule(s) broken.\n- '), out);
      // The violation object holds the same encoded path, never the raw name.
      assert.ok(!out.includes('\n::'), 'a raw line feed from the name reached the output');

      // The same holds for what the CLI prints, read from a names file as the workflow writes it.
      const run = runCheck(nulList('docs/ok.md', name));
      assert.equal(run.status, 1, run.both);
      const stdoutLines = run.stdout.replace(/\n$/, '').split('\n');
      assert.equal(stdoutLines.length, 2, `stdout must hold two lines, got:\n${run.stdout}`);
      assert.ok(
        stdoutLines[1].endsWith(` "${shown}"`),
        `the CLI line must end with "${shown}", got: ${stdoutLines[1]}`,
      );
      for (const stream of [run.stdout, run.stderr]) {
        assert.ok(
          !stream.split('\n').some((line) => line.startsWith('::')),
          `a line starts with "::":\n${stream}`,
        );
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------------
// Scenario 4
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f The names file is read as NUL-separated names (@unit)', () => {
  /** @type {Array<[string, Buffer, string, string]>} label, file bytes, result, text the output contains */
  const rows = [
    [
      'CHANGELOG.md<NUL>docs/ok.md<NUL>',
      nulList('CHANGELOG.md', 'docs/ok.md'),
      'passes',
      'exempt because of the prefix "docs/"',
    ],
    [
      'docs/ok.md<NUL>apps/x<LF>::warning::y<NUL>',
      nulList('docs/ok.md', 'apps/x\n::warning::y'),
      'fails',
      '"apps/x%0A%3A%3Awarning%3A%3Ay"',
    ],
    [
      'CHANGELOG.md<NUL>docs/guides/new.md<NUL>apps/web/guide.md<NUL>',
      nulList('CHANGELOG.md', 'docs/guides/new.md', 'apps/web/guide.md'),
      'fails',
      '"apps/web/guide.md"',
    ],
    ['(no bytes at all)', Buffer.alloc(0), 'passes', 'exempt because of the prefix "docs/"'],
    [
      'docs/ok.md<NUL><NUL>',
      Buffer.from('docs/ok.md\0\0', 'utf8'),
      'fails',
      // The empty name is offending and prints as two double quotes with nothing between them.
      `${RULE}: `,
    ],
  ];

  for (const [label, bytes, result, text] of rows) {
    test(`@INFRA-14f The names file is read as NUL-separated names: content ${label}, ${result}`, () => {
      loadPolicy();
      const run = runCheck(bytes);
      assert.equal(run.status, result === 'passes' ? 0 : 1, run.both);
      assert.ok(run.stdout.includes(text), `output must contain ${text}, got:\n${run.both}`);
      if (label.endsWith('<NUL><NUL>')) {
        const line = ruleLine(run.stdout);
        assert.ok(line, `no rule line in:\n${run.stdout}`);
        assert.ok(line.endsWith(' ""'), `the empty name must print as "", got: ${line}`);
      }
    });
  }
});

// ---------------------------------------------------------------------------------------------------
// Scenario 5
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f A direct call with unusable names throws and never passes (@unit @security)', () => {
  /** @type {Array<[string, unknown]>} how the story writes it, the value */
  const rows = [
    ['undefined', undefined],
    ['null', null],
    ['the string "docs/a.md"', 'docs/a.md'],
    ['[1]', [1]],
    ['[null]', [null]],
    ['["docs/a.md", {}]', ['docs/a.md', {}]],
  ];

  for (const [label, names] of rows) {
    test(`@INFRA-14f A direct call with unusable names throws and never passes: names ${label}`, async () => {
      const { checkPr } = await loadScript();
      const call = () =>
        checkPr({
          title: 'Update the changelog',
          head: 'docs/changelog-x',
          body: bareBody(),
          policy: loadPolicy(),
          changedNames: names,
        });
      assert.throws(
        call,
        (error) => error instanceof Error && error.message.includes(USAGE_TEXT),
        `checkPr must throw an Error that says "${USAGE_TEXT}"`,
      );
    });
  }

  test('@INFRA-14f control: an empty list and a good list do not throw', async () => {
    const empty = await judge([]);
    assert.equal(empty.passed, true, empty.message);
    const listed = await judge(['CHANGELOG.md', 'docs/a.md']);
    assert.equal(listed.passed, true, listed.message);
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rules: exit 2 for bad names input, old inputs gone, other heads ignore the variable
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f The CLI refuses a bad names input on a docs or design head and never passes (@unit @security)', () => {
  /** @type {Array<[string, () => ReturnType<typeof runCheck>]>} */
  const badInputs = (head) => [
    ['PR_CHANGED_NAMES_PATH is unset', () => runCheck(null, { head, legacy: true })],
    [
      'PR_CHANGED_NAMES_PATH is empty',
      () =>
        runCheck(nulList('docs/a.md'), { head, legacy: true, env: { PR_CHANGED_NAMES_PATH: '' } }),
    ],
    [
      'the names file does not exist',
      () =>
        runCheck(null, {
          head,
          legacy: true,
          env: { PR_CHANGED_NAMES_PATH: join(tmpdir(), 'infra-14f-no-such-names-file.bin') },
        }),
    ],
    [
      'the names path is a directory (unreadable as a file)',
      () =>
        runCheck(nulList('docs/a.md'), {
          head,
          legacy: true,
          env: { PR_CHANGED_NAMES_PATH: ROOT },
        }),
    ],
    [
      'the last byte is not NUL (one name)',
      () => runCheck(Buffer.from('docs/ok.md'), { head, legacy: true }),
    ],
    [
      'the last byte is not NUL (two names)',
      () => runCheck(Buffer.from('docs/ok.md\0docs/two.md'), { head, legacy: true }),
    ],
    ['the file holds only a line feed', () => runCheck(Buffer.from('\n'), { head, legacy: true })],
    [
      'a byte is not valid UTF-8 (0xFF)',
      () =>
        runCheck(Buffer.from([0x64, 0x6f, 0x63, 0x73, 0x2f, 0xff, 0x00]), { head, legacy: true }),
    ],
    [
      'a UTF-8 sequence is cut short (0xC3 then NUL)',
      () =>
        runCheck(Buffer.from([0x64, 0x6f, 0x63, 0x73, 0x2f, 0xc3, 0x00]), { head, legacy: true }),
    ],
  ];

  for (const head of ['docs/changelog-x', 'design/glossary']) {
    test(`@INFRA-14f control: a good NUL-terminated file passes on head "${head}"`, () => {
      loadPolicy();
      const run = runCheck(nulList('CHANGELOG.md', 'docs/a.md'), { head });
      assert.equal(run.status, 0, run.both);
      assert.ok(run.stdout.includes('exempt because of the prefix'), run.both);
    });

    for (const [what, run] of badInputs(head)) {
      test(`@INFRA-14f check exits 2, never a pass, on head "${head}" when ${what}`, () => {
        loadPolicy();
        const result = run();
        assert.equal(result.status, 2, result.both);
        assert.ok(
          !result.stdout.includes('exempt because'),
          `a pass was printed:\n${result.stdout}`,
        );
      });
    }
  }

  test('@INFRA-14f the two 14e variables are no longer read: without PR_CHANGED_NAMES_PATH the old pair does not help', () => {
    loadPolicy();
    const run = inTempDir((dir) => {
      const entries = join(dir, 'entries.jsonl');
      writeFileSync(entries, `${JSON.stringify({ name: 'CHANGELOG.md', previous: null })}\n`);
      return runCli(
        {
          PR_TITLE: 'Update the changelog',
          PR_BODY: bareBody(),
          PR_HEAD_REF: 'docs/changelog-x',
          PR_CHANGED_FILES_TOTAL: '1',
          PR_CHANGED_ENTRIES_PATH: entries,
        },
        dir,
      );
    });
    assert.equal(run.status, 2, run.both);
    assert.ok(!run.stdout.includes('exempt because'), `a pass was printed:\n${run.stdout}`);
  });

  test('@INFRA-14f the two 14e variables are no longer read: bad old values do not stop a good names file', () => {
    loadPolicy();
    const run = runCheck(nulList('CHANGELOG.md'), {
      env: {
        PR_CHANGED_FILES_TOTAL: 'abc',
        PR_CHANGED_ENTRIES_PATH: join(tmpdir(), 'infra-14f-no-entries'),
      },
    });
    assert.equal(run.status, 0, run.both);
    assert.ok(run.stdout.includes('exempt because of the prefix "docs/"'), run.both);
  });

  test('@INFRA-14f a story head ignores the names variable, even when it is bad', () => {
    loadPolicy();
    const env = { PR_CHANGED_NAMES_PATH: ROOT };
    const complete = runCheck(null, {
      head: 'story/INFRA-99-example',
      title: 'INFRA-99: Example title',
      body: completeBody(),
      env,
    });
    assert.equal(complete.status, 0, complete.both);
    const bare = runCheck(null, {
      head: 'story/INFRA-99-example',
      title: 'INFRA-99: Example title',
      env,
    });
    // The bare body fails the story rules (exit 1); the names are not read, so it is not exit 2.
    assert.equal(bare.status, 1, bare.both);
    assert.ok(bare.stdout.includes('missing-closes'), bare.both);
  });

  test('@INFRA-14f a plan/ head ignores the names variable, even when it is bad, and passes', () => {
    loadPolicy();
    const run = runCheck(Buffer.from('not a names file'), {
      head: 'plan/p0-step-2',
      title: 'Update the plan',
    });
    assert.equal(run.status, 0, run.both);
    assert.ok(run.stdout.includes('exempt because of the prefix "plan/"'), run.both);
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rule: loadPolicy refuses a folder entry without "/"
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f loadPolicy refuses a docsOnlyExempt folder that does not end in "/" (@unit @security)', () => {
  /** Runs `check` against a copy of the real policy whose docsOnlyExempt.folders is `folders`. */
  function runWithFolders(folders, head = 'docs/changelog-x') {
    return inTempDir((dir) => {
      const policy = loadPolicy();
      policy.docsOnlyExempt.folders = folders;
      const policyPath = join(dir, 'policy.json');
      writeFileSync(policyPath, JSON.stringify(policy));
      const namesPath = join(dir, 'names.bin');
      writeFileSync(namesPath, nulList('docs/a.md'));
      return runCli(
        {
          PR_TITLE: 'Update the changelog',
          PR_BODY: bareBody(),
          PR_HEAD_REF: head,
          PR_POLICY_PATH: policyPath,
          PR_CHANGED_NAMES_PATH: namesPath,
        },
        dir,
      );
    });
  }

  test('@INFRA-14f folders ["docs/"] passes', () => {
    const run = runWithFolders(['docs/']);
    assert.equal(run.status, 0, run.both);
    assert.ok(run.stdout.includes('exempt because of the prefix "docs/"'), run.both);
  });

  for (const { label, folders } of [
    { label: '["docs"]', folders: ['docs'] },
    { label: '["docs/", "design"]', folders: ['docs/', 'design'] },
  ]) {
    test(`@INFRA-14f folders ${label} ends the command with exit 2 and names the key`, () => {
      const run = runWithFolders(folders);
      assert.equal(run.status, 2, run.both);
      assert.ok(
        run.stderr.includes('docsOnlyExempt.folders'),
        `the message must name the key:\n${run.both}`,
      );
      assert.ok(!run.stdout.includes('exempt because'), `a pass was printed:\n${run.stdout}`);
    });
  }

  test('@INFRA-14f folders ["docs"] is refused whatever the head, not only on a docs-only candidate', () => {
    const run = runWithFolders(['docs'], 'story/INFRA-99-example');
    assert.equal(run.status, 2, run.both);
    assert.ok(run.stderr.includes('docsOnlyExempt.folders'), run.both);
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rules: isCleanPath and the encoder
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f isCleanPath and the percent-encoder are exported and agree with the definitions (@unit @security)', () => {
  test('@INFRA-14f isCleanPath is a clean-path test: dot, empty or parent segments, backslash and control characters are not clean', async () => {
    const { isCleanPath } = await loadScript();
    assert.equal(typeof isCleanPath, 'function', 'scripts/pr-policy.mjs must export isCleanPath');
    const clean = [
      'CHANGELOG.md',
      'docs/ok.md',
      'docs/.hidden.md',
      'docs/..notes.md',
      'docs/a...b.md',
      'docs/guide-é.md',
      'docs/a b.md',
      // Only category Cc counts: U+00A0 (no-break space) and U+2028 (line separator) are not controls.
      'docs/a\u00A0b.md',
      'docs/a\u2028b.md',
    ];
    const unclean = [
      '',
      'docs/../apps/web/page.tsx',
      '..',
      '.',
      'docs/..',
      './docs/a.md',
      'docs/./notes.md',
      'docs//notes.md',
      'docs/notes/',
      '/docs/notes.md',
      'docs\\a.md',
      'docs/a\tb.md',
      'docs/a\x7Fb.md',
      'docs/a\u0085b.md',
      'docs/a\nb.md',
    ];
    for (const path of clean)
      assert.equal(isCleanPath(path), true, `${JSON.stringify(path)} is clean`);
    for (const path of unclean)
      assert.equal(isCleanPath(path), false, `${JSON.stringify(path)} is not clean`);
    // Every control character, U+0000 to U+001F and U+007F to U+009F, makes a path not clean.
    for (let code = 0; code <= 0x9f; code += code === 0x1f ? 0x60 : 1) {
      const path = `docs/a${String.fromCharCode(code)}b.md`;
      assert.equal(
        isCleanPath(path),
        false,
        `U+${code.toString(16).padStart(4, '0')} must not be clean`,
      );
    }
  });

  test('@INFRA-14f the printed path holds only safe characters and "%" for every character U+0001 to U+00FF and the four non-ASCII rows', async () => {
    const chars = Array.from({ length: 0xff }, (_, i) => String.fromCharCode(i + 1));
    chars.push('\u0085', '\u2028', 'é', '\u{1F600}');
    for (const ch of chars) {
      // "apps/" keeps the name offending whatever the character is, so the encoder always runs.
      const name = `apps/${ch}.ts`;
      const result = await judge([name]);
      const line = ruleLine(result.message);
      const label = `U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
      assert.ok(line, `${label}: no rule line in:\n${result.message}`);
      assert.equal(lineCount(result.message), 2, `${label}: the output must hold two lines`);
      const quoted = /"([^"]*)"$/.exec(line);
      assert.ok(quoted, `${label}: the line must end with a quoted path, got: ${line}`);
      assert.match(quoted[1], /^[A-Za-z0-9._/%-]*$/, `${label}: unsafe character printed`);
      assert.equal(quoted[1], encodeReference(name), `${label}: wrong encoding`);
    }
  });

  test('@INFRA-14f the script exports the percent-encoder, and it equals the reference on the story rows', async () => {
    const mod = await loadScript();
    const found = Object.entries(mod).filter(
      ([name, value]) => /encode/i.test(name) && typeof value === 'function',
    );
    assert.equal(
      found.length,
      1,
      `scripts/pr-policy.mjs must export one function whose name contains "encode", found ${found.map(([n]) => n).join(',')}`,
    );
    const encode = found[0][1];
    for (const sample of [
      'apps/x\n::warning::y',
      'apps/100%.ts',
      'apps/\u{1F600}.ts',
      'docs/ok.md',
      '',
    ]) {
      assert.equal(encode(sample), encodeReference(sample), JSON.stringify(sample));
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rules: object and output agree; the retired rule id
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f The result object and the printed output agree, and file-list-truncated is never emitted (@unit)', () => {
  test('@INFRA-14f every violation message equals the text printed on its "- <rule>: ..." line, for every rule checkPr can emit', async () => {
    const { checkPr } = await loadScript();
    const policy = loadPolicy();
    const closes = completeBody();
    /** @type {Array<[string, object]>} a label, the input; together the cases emit all eight live rules */
    const cases = [
      [
        'story head, empty body, wrong title format',
        { head: 'story/INFRA-99-x', title: 'oops', body: '' },
      ],
      [
        'story head, other id in title, TODO, closes not first',
        {
          head: 'story/INFRA-99-x',
          title: 'INFRA-98: Other',
          body: 'Fixes #3\nCloses #4\nTODO\n',
        },
      ],
      [
        'story head, complete body',
        { head: 'story/INFRA-99-x', title: 'INFRA-99: Example', body: closes },
      ],
      ['unknown branch kind', { head: 'fix/typo', title: 'Fix a typo', body: bareBody() }],
      [
        'docs head touching code',
        {
          head: 'docs/notes',
          title: 'Notes',
          body: bareBody(),
          changedNames: ['docs/ok.md', 'apps/x\n::warning::y'],
        },
      ],
      [
        'docs head with an odd name',
        { head: 'docs/notes', title: 'Notes', body: bareBody(), changedNames: ['docs/../x'] },
      ],
    ];
    const seen = new Set();
    for (const [label, input] of cases) {
      const result = checkPr({ policy, ...input });
      const lines = result.message.split('\n');
      for (const { rule, message } of result.violations) {
        seen.add(rule);
        assert.ok(
          lines.includes(`- ${rule}: ${message}`),
          `${label}: the line for ${rule} must be "- ${rule}: <violation message>", output was:\n${result.message}`,
        );
      }
      // Every printed rule line belongs to one violation: nothing is printed that the object lacks.
      const printed = lines.filter((l) => l.startsWith('- '));
      assert.equal(
        printed.length,
        result.violations.length,
        `${label}: lines and violations differ`,
      );
    }
    for (const rule of [
      'missing-closes',
      'closes-not-first',
      'missing-scenario-table',
      'todo-marker',
      'title-id-mismatch',
      'title-format',
      'unknown-branch-kind',
      RULE,
    ]) {
      assert.ok(seen.has(rule), `the cases never produced ${rule}, so the check did not cover it`);
    }
  });

  test('@INFRA-14f RULE_IDS still holds the nine ids, and no checkPr result carries file-list-truncated', async () => {
    const { RULE_IDS } = await loadScript();
    assert.deepEqual(
      [...RULE_IDS].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)),
      [
        'closes-not-first',
        'exempt-branch-touches-code',
        'file-list-truncated',
        'missing-closes',
        'missing-scenario-table',
        'title-format',
        'title-id-mismatch',
        'todo-marker',
        'unknown-branch-kind',
      ],
    );
    // A long list of docs names, and a long list ending in code: neither is ever "cut short".
    const longDocs = Array.from({ length: 5000 }, (_, i) => `docs/f${i}.md`);
    const passing = await judge(longDocs);
    assert.equal(passing.passed, true, passing.message);
    const failing = await judge([...longDocs, 'apps/x.ts']);
    assert.equal(failing.passed, false);
    for (const result of [passing, failing]) {
      assert.ok(!rulesOf(result).includes('file-list-truncated'));
      assert.ok(!result.message.includes('file-list-truncated'));
    }
  });
});

// ---------------------------------------------------------------------------------------------------
// Checkable rule: the git flags in the workflow produce what the script reads (local repository, no network)
// ---------------------------------------------------------------------------------------------------
describe('@INFRA-14f The git flags of the workflow produce the names the script reads (@unit @security)', () => {
  /** Runs git in `cwd` with no user or system configuration; throws with the output when git fails. */
  function git(cwd, args, options = {}) {
    const run = spawnSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      {
        cwd,
        env: {
          PATH: process.env.PATH,
          GIT_CONFIG_GLOBAL: '/dev/null',
          GIT_CONFIG_NOSYSTEM: '1',
          HOME: cwd,
        },
        timeout: 20_000,
        ...options,
      },
    );
    assert.equal(run.status, 0, `git ${args.join(' ')} failed: ${run.stderr?.toString()}`);
    return run.stdout;
  }

  /**
   * Builds a repository with one commit on main (apps/web/old.ts, README.md), then a branch `pr-branch` that
   * applies `change`, and returns the names file the workflow's git flags write for it.
   */
  function namesFor(dir, change) {
    git(dir, ['init', '-q', '-b', 'main']);
    mkdirSync(join(dir, 'apps', 'web'), { recursive: true });
    mkdirSync(join(dir, 'docs'), { recursive: true });
    writeFileSync(
      join(dir, 'apps', 'web', 'old.ts'),
      'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n',
    );
    writeFileSync(join(dir, 'README.md'), 'readme\n');
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'base']);
    const base = git(dir, ['rev-parse', 'HEAD']).toString().trim();
    git(dir, ['switch', '-q', '-c', 'pr-branch']);
    change(dir);
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'head']);
    // The workflow starts from main again: a later commit on main must not leak into the listing.
    git(dir, ['switch', '-q', 'main']);
    writeFileSync(join(dir, 'README.md'), 'readme, changed on main after the branch point\n');
    git(dir, ['commit', '-q', '-am', 'main moves on']);
    const head = git(dir, ['rev-parse', 'pr-branch']).toString().trim();
    const mergeBase = git(dir, ['merge-base', 'main', head]).toString().trim();
    assert.equal(mergeBase, base, 'the test repository must branch from the first commit');
    // The flags below are the story's: -z, --name-only, --no-renames, merge base to head commit.
    return git(dir, ['diff', '-z', '--name-only', '--no-renames', mergeBase, head]);
  }

  const namesOf = (buffer) => {
    const text = buffer.toString('utf8');
    assert.ok(text === '' || text.endsWith('\0'), 'the list must end with NUL');
    return text === '' ? [] : text.slice(0, -1).split('\0');
  };

  test('@INFRA-14f a rename out of apps/ into docs/ is two names, so the check names apps/web/old.ts', () => {
    loadPolicy();
    inTempDir((dir) => {
      const bytes = namesFor(dir, (d) => {
        git(d, ['mv', 'apps/web/old.ts', 'docs/old.ts']);
      });
      assert.deepEqual(namesOf(bytes), ['apps/web/old.ts', 'docs/old.ts']);
      const run = runCheck(bytes);
      assert.equal(run.status, 1, run.both);
      assert.ok(run.stdout.includes('exempt-branch-touches-code'), run.both);
      assert.ok(run.stdout.includes('"apps/web/old.ts"'), run.both);
    });
  });

  test('@INFRA-14f a file name with a line feed stays one entry and prints percent-encoded', () => {
    loadPolicy();
    inTempDir((dir) => {
      const bytes = namesFor(dir, (d) => {
        mkdirSync(join(d, 'apps'), { recursive: true });
        writeFileSync(join(d, 'apps', 'x\n::warning::y'), 'x\n');
        writeFileSync(join(d, 'docs', 'ok.md'), 'ok\n');
      });
      assert.deepEqual(namesOf(bytes), ['apps/x\n::warning::y', 'docs/ok.md']);
      const run = runCheck(bytes);
      assert.equal(run.status, 1, run.both);
      assert.ok(run.stdout.includes('"apps/x%0A%3A%3Awarning%3A%3Ay"'), run.both);
      assert.ok(!run.stdout.split('\n').some((line) => line.startsWith('::')), run.stdout);
    });
  });

  test('@INFRA-14f a docs file with non-ASCII letters is read as is and is still docs-only', () => {
    loadPolicy();
    inTempDir((dir) => {
      const bytes = namesFor(dir, (d) => {
        writeFileSync(join(d, 'docs', 'guide-é.md'), 'guide\n');
        writeFileSync(join(d, 'CHANGELOG.md'), 'changelog\n');
      });
      // With -z git does not quote or escape non-ASCII names.
      assert.deepEqual(namesOf(bytes), ['CHANGELOG.md', 'docs/guide-é.md']);
      const run = runCheck(bytes);
      assert.equal(run.status, 0, run.both);
      assert.ok(run.stdout.includes('exempt because of the prefix "docs/"'), run.both);
    });
  });
});
