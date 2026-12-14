// INFRA-14a behaviour tests (@unit, one @security): the PR policy check and the security label step
// (docs/stories/INFRA-14a.md, issue #262). They call the exported functions of scripts/pr-policy.mjs
// against body fixtures and file lists, and run its CLI with hostile text in a throwaway directory.
// Needs node only: no network, no GitHub, no Docker. Run: node --test tests/infra/INFRA-14a.policy.test.mjs
//
// THE INTERFACE THE DEVELOPER BUILDS (written by test-engineer; the tests are the contract)
// ----------------------------------------------------------------------------------------
// scripts/pr-policy.mjs, ES module, Node built-ins only. Exports:
//
//   RULE_IDS: readonly string[]  the nine ids: missing-closes, closes-not-first, missing-scenario-table,
//                                todo-marker, title-id-mismatch, title-format, unknown-branch-kind,
//                                exempt-branch-touches-code, file-list-truncated (both added by INFRA-14e)
//   CLOSE_KEYWORD_SOURCE   '(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s+#[0-9]+'  (flags i; the gate's regex,
//                          with [[:space:]] written as \s)
//   SCENARIO_TABLE_TEXT    '| Scenario'
//   TODO_SOURCE            'TODO|TBD'
//   HEAD_SOURCE            '^(story|design|adr)/([A-Z]+-[0-9]+[a-z]?)-'   (group 2 is the story ID)
//     These four strings are what the parity test compares with scripts/merge-gate.sh.
//
//   checkPr({ title, body, head, policy }) -> { passed, exemptPrefix, violations, message }
//     title, head: strings. body: string, may be "". policy: { exemptPrefixes: string[] }.
//     passed        boolean, true when violations is empty.
//     exemptPrefix  the matching entry of policy.exemptPrefixes when the head starts with one, else null.
//                   An exempt PR is never checked further: passed is true, violations is [].
//     violations    array of { rule, message }, rule one of RULE_IDS. Each rule id appears at most once;
//                   the order is not constrained.
//     message       one string for people: every violated rule id appears in it, with its explanation; for
//                   an exempt PR it contains exactly   exempt because of the prefix "<prefix>"
//                   (for example: exempt because of the prefix "prd/").
//     Rules, in the story's words:
//       head kind     head matches HEAD_SOURCE -> a story kind. Else head starts with an exempt prefix ->
//                     exempt. Else the single violation unknown-branch-kind (no title or body rules run).
//       title         ID = group 2 of HEAD_SOURCE. title matches ^<ID>: .+  -> fine. Else, when it matches
//                     ^[A-Z]+-[0-9]+[a-z]?: .+ with a different ID -> title-id-mismatch. Else -> title-format.
//       missing-closes            no line of the body starts with "Closes #" followed by digits.
//                                 A trailing CR (CRLF bodies from the GitHub web editor) is not part of the line.
//       closes-not-first          a closing line exists, but the FIRST match of CLOSE_KEYWORD_SOURCE
//                                 (case-insensitive, anywhere in the body) is not on that line.
//       missing-scenario-table    body does not contain SCENARIO_TABLE_TEXT.
//       todo-marker               body matches TODO_SOURCE (case-sensitive).
//
//   securityLabelStep({ changedFiles, labels, securityPaths })
//       -> { add: string[], remove: string[], message }
//     changedFiles: string[] of repo-relative paths (a rename lists both names). labels: string[] of the
//     PR's current label names. securityPaths: globs as in .github/pr-policy.json.
//     add     ["security"] when any changed file matches any glob, else []. (The tests do not constrain
//             whether add repeats "security" when the PR already has it; the API call is idempotent.)
//     remove  ALWAYS []. The label is never removed by automation.
//     message contains the word "kept" when labels includes "security" and no changed file matches.
//
//   matchesGlob(path, glob) -> boolean
//     "**" = zero or more whole directories, "*" = any characters inside one path segment (never "/"),
//     every other character literal (so "." is a dot), whole-path match, no brace or "?" support.
//
// CLI: node scripts/pr-policy.mjs check | label   (anything else: usage on stderr, exit 2)
//   Environment, read as plain data and never passed to a shell, eval or child process:
//     PR_TITLE, PR_HEAD_REF       required, non-empty (check)
//     PR_BODY                     optional; unset or "" means an empty body (GitHub sends null for no body)
//     PR_LABELS                   label step; JSON array of strings, unset or "" means []
//     PR_CHANGED_FILES_PATH       label step, required; file with one changed path per line
//     PR_POLICY_PATH              optional; default is .github/pr-policy.json next to the script's own
//                                 folder, NOT relative to the working directory
//   check: prints checkPr's message to stdout. Exit 0 when passed, 1 when not.
//   label: prints securityLabelStep's message to stdout and, when add is non-empty, one extra stdout line
//          for each label, exactly   add-label: security     Exit 0 always on success.
//   Exit 2 (both commands): missing required variable, unreadable or invalid policy or file list, bad usage.
//
// .github/pr-policy.json: { "exemptPrefixes": string[], "securityPaths": string[] } and nothing else the
//   script needs. exemptPrefixes are heads such as "prd/" (match is startsWith).
//
// Rule of the tests: a failure means missing or wrong behaviour. The tests read the real policy file and
// the real script, so until both exist every test below fails with "Cannot find module" or ENOENT.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'pr-policy.mjs');
const POLICY_PATH = join(ROOT, '.github', 'pr-policy.json');
const FIXTURES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14a');

/** Imports the script on first use, so a missing file fails each test with its own clear error. */
let scriptModule;
const loadScript = () => (scriptModule ??= import(pathToFileURL(SCRIPT).href));
/** The real policy file the workflow will read; the tests must not carry their own copy of it. */
const loadPolicy = () => JSON.parse(readFileSync(POLICY_PATH, 'utf8'));
const body = (name) => readFileSync(join(FIXTURES, 'bodies', `${name}.md`), 'utf8');
const changedFiles = () => JSON.parse(readFileSync(join(FIXTURES, 'changed-files.json'), 'utf8'));
const rulesOf = (result) => result.violations.map((v) => v.rule);

/**
 * Runs the CLI as the workflow would: a fresh environment holding only PATH plus the given variables, in a
 * working directory that is not the repo, so a script that resolves its policy or files from the cwd fails.
 */
function runCli(args, env, cwd) {
  // Without this guard Node exits 1 for a missing file, which is also the "policy failed" code.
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
  const dir = mkdtempSync(join(tmpdir(), 'infra-14a-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('@INFRA-14a A complete story PR passes the policy check (@unit)', () => {
  test('@INFRA-14a a story PR with a closing line and a scenario table passes', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'INFRA-99: Example title',
      head: 'story/INFRA-99-example',
      body: body('complete'),
      policy: loadPolicy(),
    });
    assert.deepEqual(result.violations, []);
    assert.equal(result.passed, true);
    assert.equal(result.exemptPrefix, null, 'a story PR is not exempt');
  });

  test('@INFRA-14a a body edited in the GitHub web editor (CRLF line ends) still passes', async () => {
    // GitHub stores what the browser sends, and browsers send CRLF; "Closes #123\r" must still be a closing line.
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'INFRA-99: Example title',
      head: 'story/INFRA-99-example',
      body: body('complete').replaceAll('\n', '\r\n'),
      policy: loadPolicy(),
    });
    assert.deepEqual(result.violations, []);
  });
});

describe('@INFRA-14a A PR that breaks a rule fails and the message names the rule (@unit)', () => {
  // Every Examples row of the story, in order (9 of 9).
  const rows = [
    ['story/INFRA-99-example', 'INFRA-99: Example', 'no-closes-line', 'missing-closes'],
    ['story/INFRA-99-example', 'INFRA-99: Example', 'closes-mid-line', 'missing-closes'],
    ['story/INFRA-99-example', 'INFRA-99: Example', 'other-keyword-first', 'closes-not-first'],
    ['story/INFRA-99-example', 'INFRA-99: Example', 'no-scenario-table', 'missing-scenario-table'],
    ['story/INFRA-99-example', 'INFRA-99: Example', 'todo-marker', 'todo-marker'],
    ['story/INFRA-99-example', 'INFRA-98: Example', 'complete', 'title-id-mismatch'],
    ['story/INFRA-99-example', 'INFRA-99 Example', 'complete', 'title-format'],
    ['design/UX-04-board', 'UX-04 Board', 'complete', 'title-format'],
    ['fix/typo', 'Fix a typo', 'complete', 'unknown-branch-kind'],
  ];

  for (const [head, title, bodyName, rule] of rows) {
    test(`@INFRA-14a head "${head}", title "${title}", body "${bodyName}" fails with ${rule}`, async () => {
      const { checkPr } = await loadScript();
      const result = checkPr({ title, head, body: body(bodyName), policy: loadPolicy() });
      assert.equal(result.passed, false);
      assert.deepEqual(rulesOf(result), [rule], 'exactly the one rule this row breaks');
      assert.ok(
        result.message.includes(rule),
        `message must name "${rule}", got: ${result.message}`,
      );
    });
  }

  test('@INFRA-14a the nine rule ids are exported and each Examples row uses one of them', async () => {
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
    for (const [, , , rule] of rows) assert.ok(RULE_IDS.includes(rule), rule);
  });

  test('@INFRA-14a an empty body (GitHub sends no body for a PR without one) fails both body rules', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'INFRA-99: Example',
      head: 'story/INFRA-99-example',
      body: '',
      policy: loadPolicy(),
    });
    assert.deepEqual(rulesOf(result).sort(), ['missing-closes', 'missing-scenario-table']);
  });

  test('@INFRA-14a a body with several broken rules reports every one in a single message', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'INFRA-98 Example',
      head: 'story/INFRA-99-example',
      body: 'TODO',
      policy: loadPolicy(),
    });
    const expected = ['missing-closes', 'missing-scenario-table', 'title-format', 'todo-marker'];
    assert.deepEqual(rulesOf(result).sort(), expected);
    for (const rule of expected) assert.ok(result.message.includes(rule), `message lacks ${rule}`);
  });
});

describe('@INFRA-14a Branches that carry no story are exempt (@unit)', () => {
  const rows = [
    ['prd/step-2-sign-in', 'prd/'],
    ['meta/hook-gaps', 'meta/'],
    ['plan/p0-step-2', 'plan/'],
    ['renovate/github-actions', 'renovate/'],
    ['dependabot/npm/foo', 'dependabot/'],
  ];

  for (const [head, prefix] of rows) {
    test(`@INFRA-14a head "${head}" is exempt because of the prefix "${prefix}"`, async () => {
      const { checkPr } = await loadScript();
      // A title that would break the story format and a body with no closing line and no table.
      const result = checkPr({
        title: 'Update the example',
        head,
        body: body('bare'),
        policy: loadPolicy(),
      });
      assert.equal(result.passed, true);
      assert.deepEqual(result.violations, []);
      assert.equal(result.exemptPrefix, prefix);
      assert.ok(
        result.message.includes(`exempt because of the prefix "${prefix}"`),
        `message must say it, got: ${result.message}`,
      );
    });
  }

  test('@INFRA-14a a story head is never exempt, whatever the body', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: 'INFRA-99: Example',
      head: 'story/INFRA-99-example',
      body: body('bare'),
      policy: loadPolicy(),
    });
    assert.equal(result.passed, false);
    assert.equal(result.exemptPrefix, null);
  });
});

describe('@INFRA-14a A PR that touches a security path gets the security label (@unit)', () => {
  // Every Examples row of the story, in order (18 of 18).
  const files = [
    'packages/db/src/rls.ts',
    'packages/db/src/policies/rls-tickets.sql',
    'packages/db/migrations/0007_add_sla.sql',
    'apps/api/src/auth/session.ts',
    'apps/api/src/plugins/tenant-context.ts',
    'apps/api/src/realtime/rooms.ts',
    'apps/api/src/routes/inbound/postmark.routes.ts',
    'packages/realtime/src/sequence.ts',
    'packages/services/src/chat/send-message.ts',
    'packages/services/src/privacy/erase-contact.ts',
    'packages/email/src/send-email.ts',
    'packages/ai/src/gateway.ts',
    'apps/api/src/routes/uploads/presign.routes.ts',
    'apps/api/src/routes/webhooks/outbound.routes.ts',
    'apps/worker/src/jobs/webhooks/deliver.job.ts',
    'apps/api/src/routes/privacy/export.routes.ts',
    'apps/worker/src/jobs/privacy/erase.job.ts',
    'apps/worker/src/jobs/retention/purge-tickets.job.ts',
  ];

  for (const file of files) {
    test(`@INFRA-14a changed file "${file}" asks for the label security`, async () => {
      const { securityLabelStep } = await loadScript();
      const step = securityLabelStep({
        changedFiles: [file],
        labels: [],
        securityPaths: loadPolicy().securityPaths,
      });
      assert.deepEqual(step.add, ['security']);
      assert.deepEqual(step.remove, []);
    });
  }

  test('@INFRA-14a one security file among many ordinary ones is enough', async () => {
    const { securityLabelStep } = await loadScript();
    const step = securityLabelStep({
      changedFiles: [...changedFiles()['no-security-paths'], 'packages/ai/src/gateway.ts'],
      labels: [],
      securityPaths: loadPolicy().securityPaths,
    });
    assert.deepEqual(step.add, ['security']);
  });
});

describe('@INFRA-14a A PR that touches no security path gets no label (@unit)', () => {
  test('@INFRA-14a four ordinary files, including packages/db/src/schema, ask for no label', async () => {
    const { securityLabelStep } = await loadScript();
    const step = securityLabelStep({
      changedFiles: changedFiles()['no-security-paths'],
      labels: [],
      securityPaths: loadPolicy().securityPaths,
    });
    assert.deepEqual(step.add, []);
    assert.deepEqual(step.remove, []);
  });

  test('@INFRA-14a an empty file list asks for no label', async () => {
    const { securityLabelStep } = await loadScript();
    const step = securityLabelStep({
      changedFiles: [],
      labels: [],
      securityPaths: loadPolicy().securityPaths,
    });
    assert.deepEqual(step.add, []);
  });
});

describe('@INFRA-14a The security label is never removed by automation (@unit)', () => {
  test('@INFRA-14a a labelled PR whose files no longer touch a security path keeps the label', async () => {
    const { securityLabelStep } = await loadScript();
    const step = securityLabelStep({
      changedFiles: changedFiles()['no-security-paths'],
      labels: ['security', 'story'],
      securityPaths: loadPolicy().securityPaths,
    });
    assert.deepEqual(step.remove, [], 'the step must never ask for a removal');
    assert.deepEqual(step.add, []);
    assert.match(
      step.message,
      /\bkept\b/i,
      `message must say the label is kept, got: ${step.message}`,
    );
  });
});

describe('@INFRA-14a Glob semantics of the security paths (@unit)', () => {
  // The "Glob semantics" row of the story: ** is zero or more directories, * stays in one segment.
  const matches = [
    ['packages/db/src/rls.ts', 'packages/db/**/rls*'],
    ['packages/db/rls.ts', 'packages/db/**/rls*'],
    ['packages/db/src/policies/rls-tickets.sql', 'packages/db/**/rls*'],
    ['packages/db/migrations/0007_add_sla.sql', 'packages/db/migrations/**'],
    ['packages/db/migrations/2026/12/x.sql', 'packages/db/migrations/**'],
    ['packages/realtime/src/sequence.ts', 'packages/realtime/**'],
    ['a/b.ts', 'a/**/b.ts'],
    ['a/x/y/b.ts', 'a/**/b.ts'],
    ['a/c.ts', 'a/*.ts'],
  ];
  const nonMatches = [
    // A folder named rls/ is not matched by the CLAUDE.md glob (open question 4a, kept verbatim).
    ['packages/db/src/rls/policy.sql', 'packages/db/**/rls*'],
    ['packages/db/src/schema/tickets.ts', 'packages/db/**/rls*'],
    ['packages/dbx/migrations/a.sql', 'packages/db/migrations/**'],
    ['apps/api/src/authx/a.ts', 'apps/api/src/auth/**'],
    ['packages/realtime-extra/a.ts', 'packages/realtime/**'],
    ['a/b/c.ts', 'a/*.ts'],
    ['docs/guidesXmd', 'docs/guides.md'],
  ];

  for (const [path, glob] of matches) {
    test(`@INFRA-14a "${glob}" matches "${path}"`, async () => {
      const { matchesGlob } = await loadScript();
      assert.equal(matchesGlob(path, glob), true);
    });
  }
  for (const [path, glob] of nonMatches) {
    test(`@INFRA-14a "${glob}" does not match "${path}"`, async () => {
      const { matchesGlob } = await loadScript();
      assert.equal(matchesGlob(path, glob), false);
    });
  }
});

describe('@INFRA-14a The CLI reads the PR from environment variables and files (@unit)', () => {
  const storyEnv = {
    PR_TITLE: 'INFRA-99: Example title',
    PR_HEAD_REF: 'story/INFRA-99-example',
  };

  test('@INFRA-14a check exits 0 for a complete story PR, run from outside the repo', () => {
    inTempDir((cwd) => {
      const run = runCli(['check'], { ...storyEnv, PR_BODY: body('complete') }, cwd);
      assert.equal(run.status, 0, run.both);
    });
  });

  test('@INFRA-14a check exits 1 and prints the rule id for a body with no closing line', () => {
    inTempDir((cwd) => {
      const run = runCli(['check'], { ...storyEnv, PR_BODY: body('no-closes-line') }, cwd);
      assert.equal(run.status, 1, run.both);
      assert.match(run.both, /missing-closes/);
    });
  });

  test('@INFRA-14a check treats an unset PR_BODY as an empty body, not as a crash', () => {
    inTempDir((cwd) => {
      const run = runCli(['check'], storyEnv, cwd);
      assert.equal(run.status, 1, run.both);
      assert.match(run.both, /missing-closes/);
    });
  });

  test('@INFRA-14a check exits 2 when PR_HEAD_REF is missing', () => {
    inTempDir((cwd) => {
      const run = runCli(
        ['check'],
        { PR_TITLE: 'INFRA-99: Example title', PR_BODY: body('complete') },
        cwd,
      );
      assert.equal(run.status, 2, run.both);
    });
  });

  test('@INFRA-14a an unknown command exits 2', () => {
    inTempDir((cwd) => {
      const run = runCli(['frobnicate'], storyEnv, cwd);
      assert.equal(run.status, 2, run.both);
    });
  });

  test('@INFRA-14a label prints add-label: security for a security file and exits 0', () => {
    inTempDir((cwd) => {
      const list = join(cwd, 'files.txt');
      writeFileSync(
        list,
        'docs/guides/github-projects.md\npackages/db/migrations/0007_add_sla.sql\n',
      );
      const run = runCli(['label'], { PR_LABELS: '[]', PR_CHANGED_FILES_PATH: list }, cwd);
      assert.equal(run.status, 0, run.both);
      assert.match(run.stdout, /^add-label: security$/m);
    });
  });

  test('@INFRA-14a label prints no add-label or remove-label line for ordinary files', () => {
    inTempDir((cwd) => {
      const list = join(cwd, 'files.txt');
      writeFileSync(list, `${changedFiles()['no-security-paths'].join('\n')}\n`);
      const run = runCli(['label'], { PR_LABELS: '[]', PR_CHANGED_FILES_PATH: list }, cwd);
      assert.equal(run.status, 0, run.both);
      assert.doesNotMatch(run.stdout, /add-label:|remove-label:/);
    });
  });

  test('@INFRA-14a label keeps an existing security label: no remove line, output says kept', () => {
    inTempDir((cwd) => {
      const list = join(cwd, 'files.txt');
      writeFileSync(list, `${changedFiles()['no-security-paths'].join('\n')}\n`);
      const run = runCli(
        ['label'],
        { PR_LABELS: '["security"]', PR_CHANGED_FILES_PATH: list },
        cwd,
      );
      assert.equal(run.status, 0, run.both);
      assert.doesNotMatch(run.stdout, /remove-label:/);
      assert.match(run.stdout, /\bkept\b/i);
    });
  });

  test('@INFRA-14a label exits 2 when the changed-file list cannot be read', () => {
    inTempDir((cwd) => {
      const run = runCli(
        ['label'],
        { PR_LABELS: '[]', PR_CHANGED_FILES_PATH: join(cwd, 'missing.txt') },
        cwd,
      );
      assert.equal(run.status, 2, run.both);
    });
  });
});

describe('@INFRA-14a PR text is data and never runs as a command (@unit @security)', () => {
  // Each marker sits behind "::error::", the workflow command GitHub would act on if the script echoed it.
  const MARK = {
    title: 'MARK-4f1c-title',
    body: 'MARK-4f1c-body',
    head: 'MARK-4f1c-head',
    file: 'MARK-4f1c-file',
    label: 'MARK-4f1c-label',
  };
  const hostileTitle = `x"; touch INJECTED; ::error::${MARK.title} #`;
  const hostileLines = `$(touch INJECTED)\n\`touch INJECTED\`\n::error::${MARK.body}\n`;

  /** Output must carry no marker and no line that GitHub would read as a workflow command. */
  const assertNoPrText = (run, what) => {
    for (const [stream, text] of [
      ['stdout', run.stdout],
      ['stderr', run.stderr],
    ]) {
      for (const marker of Object.values(MARK)) {
        assert.ok(!text.includes(marker), `${what}: ${stream} repeats PR text ${marker}:\n${text}`);
      }
      assert.ok(
        !text.split('\n').some((line) => line.startsWith('::')),
        `${what}: ${stream} has a line starting with "::":\n${text}`,
      );
    }
  };

  test('@INFRA-14a hostile title, body and head are read as text; no INJECTED file appears', () => {
    inTempDir((cwd) => {
      // Run 1: the story's own example. The title is not "<ID>: ...", the body has no closing line or table.
      const hostile = runCli(
        ['check'],
        { PR_TITLE: hostileTitle, PR_BODY: hostileLines, PR_HEAD_REF: 'story/INFRA-99-example' },
        cwd,
      );
      assert.equal(hostile.status, 1, `normal verdict is a failure; got: ${hostile.both}`);
      for (const rule of ['title-format', 'missing-closes', 'missing-scenario-table']) {
        assert.ok(hostile.both.includes(rule), `output must name ${rule}, got: ${hostile.both}`);
      }
      assertNoPrText(hostile, 'check with a hostile title and body');

      // Run 2: the same shell syntax inside an otherwise complete PR, and in the head ref. The verdict
      // must be the normal pass: hostile text neither runs nor changes the result.
      const hostileButComplete = runCli(
        ['check'],
        {
          PR_TITLE: `INFRA-99: x"; touch INJECTED; ::error::${MARK.title} #`,
          PR_BODY: `${body('complete')}\n${hostileLines}`,
          PR_HEAD_REF: `story/INFRA-99-$(touch INJECTED)::error::${MARK.head}`,
        },
        cwd,
      );
      assert.equal(hostileButComplete.status, 0, hostileButComplete.both);
      assertNoPrText(hostileButComplete, 'check with a hostile head');

      // Run 2b: a head that is neither a story nor exempt is reported without being echoed.
      const hostileHead = runCli(
        ['check'],
        { PR_TITLE: 'INFRA-99: x', PR_BODY: '', PR_HEAD_REF: `feature/::error::${MARK.head}` },
        cwd,
      );
      assert.equal(hostileHead.status, 1, hostileHead.both);
      assert.ok(hostileHead.both.includes('unknown-branch-kind'), hostileHead.both);
      assertNoPrText(hostileHead, 'check with an unknown hostile head');

      // Run 3: the label step with hostile labels and a hostile file name, one of them a security path
      // so the label is wanted and the step has the most to say.
      const list = join(cwd, 'files.txt');
      writeFileSync(
        list,
        `docs/$(touch INJECTED).md\n\`touch INJECTED\`\npackages/db/migrations/::error::${MARK.file}.sql\n`,
      );
      const label = runCli(
        ['label'],
        {
          PR_LABELS: `["$(touch INJECTED)","::error::${MARK.label}"]`,
          PR_CHANGED_FILES_PATH: list,
        },
        cwd,
      );
      assert.equal(label.status, 0, label.both);
      assertNoPrText(label, 'label with hostile labels and file names');

      assert.equal(
        existsSync(join(cwd, 'INJECTED')),
        false,
        'INJECTED was created in the working directory',
      );
      assert.equal(
        existsSync(join(ROOT, 'INJECTED')),
        false,
        'INJECTED was created in the repo root',
      );
    });
  });

  test('@INFRA-14a the same hostile text passed to the exported function gives the same verdict', async () => {
    const { checkPr } = await loadScript();
    const result = checkPr({
      title: hostileTitle,
      body: hostileLines,
      head: 'story/INFRA-99-example',
      policy: loadPolicy(),
    });
    assert.deepEqual(rulesOf(result).sort(), [
      'missing-closes',
      'missing-scenario-table',
      'title-format',
    ]);
  });

  test('@INFRA-14a the script source starts no process and evaluates no string', () => {
    // Static backstop: a script that never spawns or evals cannot run PR text, whatever the test input.
    const source = readFileSync(SCRIPT, 'utf8');
    assert.doesNotMatch(source, /child_process|\beval\s*\(|new\s+Function\s*\(|node:vm\b/);
  });
});
