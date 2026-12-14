// INFRA-14b decision tests (@unit, @security): the seven scenarios of docs/stories/INFRA-14b.md (issue #263)
// against scripts/board-automation.mjs, which does not exist yet. A fake API client stands in for GitHub, so
// there is no network: the tests prove what the script decides and which calls it makes, never GitHub itself.
// Run: node --test tests/infra/INFRA-14b.decisions.test.mjs
//
// THE INTERFACE devops-engineer builds (every name below is what these tests import or call):
//
//   scripts/board-automation.mjs exports, and must not run anything when imported (guard the CLI with an
//   "is this the entry file" check):
//     STATUS_NAMES                  ['Backlog','Ready','In progress','In review','Needs Mohsin','Done']
//     PROTECTED_STATUSES            ['Needs Mohsin','Done']
//     DEFAULT_BOARD_OWNER           'ProjectsPortfolio101'
//     DEFAULT_BOARD_NUMBER          2   (a number)
//     targetStatus(isDraft)         true -> 'In progress', false -> 'In review'
//     decidePrMove({ current, isDraft })
//         -> { action: 'move', status }                      when current is not protected
//         -> { action: 'none', reason: 'protected-status' }  when current is in PROTECTED_STATUSES
//     parseDependencies(body)       issue numbers (numbers, in order) found on the `**Depends on:**` line of an
//                                   issue body; [] for null, no such line, or a line without a #<number>
//     run({ mode, env, client, log })   -> Promise<number>, 0 when the run ends successfully. Rejects (throws)
//                                   on any error, so the CLI wrapper can exit non-zero. `log(line)` is called
//                                   once per output line (default console.log). Never print a token.
//         mode 'pr'      env: GH_TOKEN, GITHUB_REPOSITORY, PR_NUMBER      (BOARD_OWNER, BOARD_NUMBER optional)
//         mode 'label'   env: GH_TOKEN, GITHUB_REPOSITORY, ISSUE_NUMBER, LABEL_NAME (+ the optional two)
//         mode 'unblock' env: GH_TOKEN, GITHUB_REPOSITORY, ISSUE_NUMBER (the issue that just closed)
//       An empty string for BOARD_OWNER or BOARD_NUMBER means "not set" (a missing repository variable is
//       passed by the workflow as an empty string). Modes 'pr' and 'label' need the board credential, which is
//       env.GH_TOKEN: unset or empty means no client call at all, one output line saying
//       "board credential is missing", and 0. Mode 'unblock' never uses the board.
//
//   The injected `client`. Every method is async; the real one wraps `gh api graphql` / `gh issue` / REST.
//   Arguments are one object; `repo` is "owner/name" from GITHUB_REPOSITORY.
//     getProject({ owner, number })          -> { id, fields: [{ id, name, options?: [{ id, name }] }] }
//                                               (the `gh project field-list` shape). Find the Status field and
//                                               each option ID by NAME at run time; store no ID.
//     getPullRequest({ repo, number })       -> { number, isDraft, closingIssues: [{ number }] }
//                                               (isDraft and closingIssuesReferences, read when the job runs)
//     getBoardItem({ owner, number, repo, issueNumber }) -> { itemId, status } | null
//                                               (null = the issue is not on the board; status is the name of
//                                               the current Status option, or null when none is set)
//     setStatus({ projectId, itemId, fieldId, optionId })   -> void   (a board WRITE)
//     getIssue({ repo, number })             -> { number, state: 'open'|'closed', labels: [name], body }
//     listOpenIssuesWithLabel({ repo, label }) -> [{ number, state, labels: [name], body }]
//     removeLabel({ repo, number, label })   -> void   (an issue WRITE)
//   Round 1 additions (14 Dec 2026), same interface, no new method:
//     - Mode 'pr' also reads the labels of each linked issue with getIssue({ repo, number }) and treats an issue
//       that carries `needs-mohsin` like the Status "Needs Mohsin": no write, and an output line that contains
//       "protected" and "needs-mohsin". The labels are read again just before the write, because the label can
//       arrive while the job runs; the second read wins.
//     - A card that already has the target Status gets no setStatus call (modes 'pr' and 'label').
//     - removeLabel that fails because the label is already gone (an error whose message holds "HTTP 404", and
//       whose `status` is 404) is not a failure: the run goes on to the next issue, ends 0 and says so. Any other
//       failure (for example "HTTP 403") still rejects.
//   Output lines carry these tokens: no-linked-issue, not-on-board, protected-status (together with the
//   Status name), dependency-open (together with the open dependency as #<n>), and the phrase
//   "board credential is missing".
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'board-automation.mjs');
const FIXTURES = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14b');
const json = (rel) => JSON.parse(readFileSync(join(FIXTURES, rel), 'utf8'));
const body = (name) => readFileSync(join(FIXTURES, 'bodies', `${name}.md`), 'utf8');

/** Imports the script, with a clear failure while it does not exist yet. */
async function loadScript() {
  assert.ok(existsSync(SCRIPT), 'scripts/board-automation.mjs does not exist yet');
  return import(pathToFileURL(SCRIPT).href);
}

const PROJECT = json('project.json');
const STATUS_FIELD = PROJECT.fields.find((f) => f.name === 'Status');
const optionId = (name) => STATUS_FIELD.options.find((o) => o.name === name).id;
const TOKEN = 'example-installation-token';
const REPO = 'example-org/helpdesk';
const ITEM_ID = (n) => `PVTI_example_${n}`;

/**
 * A fake API client that records every call as { method, args } in `client.calls`. Data comes from the
 * options; asking for something the test did not set up throws, so a wrong call shows up as a failure.
 */
function fakeClient({
  pr,
  items = {},
  issues = {},
  blocked = [],
  labelReads = {},
  removeLabelErrors = {},
} = {}) {
  const calls = [];
  const record = (method, args) => calls.push({ method, args });
  const readsOf = {};
  return {
    calls,
    async getProject(args) {
      record('getProject', args);
      return structuredClone(PROJECT);
    },
    async getPullRequest(args) {
      record('getPullRequest', args);
      assert.ok(pr, 'the fake client has no PR set up');
      return structuredClone(pr);
    },
    async getBoardItem(args) {
      record('getBoardItem', args);
      return structuredClone(items[args.issueNumber] ?? null);
    },
    async setStatus(args) {
      record('setStatus', args);
    },
    async getIssue(args) {
      record('getIssue', args);
      const sequence = labelReads[args.number];
      if (sequence) {
        // The label lists of successive reads of one issue; the last list repeats once they run out.
        const at = readsOf[args.number] ?? 0;
        readsOf[args.number] = at + 1;
        return {
          number: args.number,
          state: 'open',
          labels: structuredClone(sequence[Math.min(at, sequence.length - 1)]),
          body: '',
        };
      }
      // In PR runs the script may read the labels of the issues a PR closes; with nothing set up they have none.
      if (!issues[args.number] && pr) {
        return { number: args.number, state: 'open', labels: [], body: '' };
      }
      assert.ok(issues[args.number], `the fake client has no issue #${args.number}`);
      return structuredClone(issues[args.number]);
    },
    async listOpenIssuesWithLabel(args) {
      record('listOpenIssuesWithLabel', args);
      return structuredClone(blocked);
    },
    async removeLabel(args) {
      record('removeLabel', args);
      if (removeLabelErrors[args.number]) throw removeLabelErrors[args.number];
    },
  };
}

/** The calls that change something: a board write or a label removal. */
const writes = (client) =>
  client.calls.filter((c) => c.method === 'setStatus' || c.method === 'removeLabel');

/** Runs the script once and returns its exit code, its output lines and the client. */
async function runOnce({ mode, env = {}, client }) {
  const { run } = await loadScript();
  const out = [];
  const code = await run({
    mode,
    env: { GH_TOKEN: TOKEN, GITHUB_REPOSITORY: REPO, ...env },
    client,
    log: (line) => out.push(String(line)),
  });
  return { code, out, text: out.join('\n'), client };
}

const issue = (number, state, labels, text) => ({ number, state, labels, body: text });

/** A PR event for PR #40 whose linked issue #20 is at the given Status (or off the board when null). */
function prRun({ current, draft, prFile }) {
  const pr = json(
    `prs/${prFile ?? (draft ? 'pr-draft-closes-20.json' : 'pr-ready-closes-20.json')}`,
  );
  const items = current === null ? {} : { 20: { itemId: ITEM_ID(20), status: current } };
  return runOnce({ mode: 'pr', env: { PR_NUMBER: '40' }, client: fakeClient({ pr, items }) });
}

describe('@INFRA-14b A PR event moves the linked issue by the PR draft state (@unit)', () => {
  const rows = [
    { current: 'Ready', draft: true, target: 'In progress' },
    { current: 'Backlog', draft: true, target: 'In progress' },
    { current: 'Ready', draft: false, target: 'In review' },
    { current: 'In progress', draft: false, target: 'In review' },
    { current: 'In review', draft: true, target: 'In progress' },
  ];
  for (const row of rows) {
    test(`@INFRA-14b A PR's draft state moves its linked issue: Status "${row.current}", draft ${row.draft} -> "${row.target}"`, async () => {
      const { code, client } = await prRun(row);
      assert.equal(code, 0);
      assert.deepEqual(
        writes(client),
        [
          {
            method: 'setStatus',
            args: {
              projectId: PROJECT.id,
              itemId: ITEM_ID(20),
              fieldId: STATUS_FIELD.id,
              optionId: optionId(row.target),
            },
          },
        ],
        'exactly one board write: Status of issue #20, option found by name',
      );
    });
  }

  test('@INFRA-14b the PR draft flag is read from the API when the job runs, not taken from the event', async () => {
    // The event that woke the job says "ready_for_review"; the PR is a draft again by the time the job reads it.
    const pr = json('prs/pr-draft-closes-20.json');
    const client = fakeClient({ pr, items: { 20: { itemId: ITEM_ID(20), status: 'In review' } } });
    const { code } = await runOnce({
      mode: 'pr',
      env: { PR_NUMBER: '40', GITHUB_EVENT_ACTION: 'ready_for_review' },
      client,
    });
    assert.equal(code, 0);
    assert.deepEqual(
      client.calls.find((c) => c.method === 'getPullRequest')?.args,
      { repo: REPO, number: 40 },
      'the script reads the PR (number as a number) from the API',
    );
    assert.equal(writes(client)[0]?.args.optionId, optionId('In progress'));
  });

  test('@INFRA-14b a PR that closes two issues moves each one by its own Status', async () => {
    const pr = json('prs/pr-ready-closes-20-and-21.json');
    const client = fakeClient({
      pr,
      items: {
        20: { itemId: ITEM_ID(20), status: 'Ready' },
        21: { itemId: ITEM_ID(21), status: 'Needs Mohsin' },
      },
    });
    const { code, text } = await runOnce({ mode: 'pr', env: { PR_NUMBER: '40' }, client });
    assert.equal(code, 0);
    assert.deepEqual(
      writes(client).map((c) => [c.args.itemId, c.args.optionId]),
      [[ITEM_ID(20), optionId('In review')]],
      '#20 moves, #21 is protected',
    );
    assert.match(text, /protected/i);
  });

  test('@INFRA-14b the board is project 2 of ProjectsPortfolio101 unless BOARD_OWNER and BOARD_NUMBER say otherwise; an empty variable counts as unset', async () => {
    const script = await loadScript();
    assert.equal(script.DEFAULT_BOARD_OWNER, 'ProjectsPortfolio101');
    assert.equal(script.DEFAULT_BOARD_NUMBER, 2);
    const board = async (env) => {
      const pr = json('prs/pr-draft-closes-20.json');
      const items = { 20: { itemId: ITEM_ID(20), status: 'Ready' } };
      const { client } = await runOnce({
        mode: 'pr',
        env: { PR_NUMBER: '40', ...env },
        client: fakeClient({ pr, items }),
      });
      return client.calls.find((c) => c.method === 'getProject').args;
    };
    assert.deepEqual(await board({}), { owner: 'ProjectsPortfolio101', number: 2 });
    assert.deepEqual(await board({ BOARD_OWNER: '', BOARD_NUMBER: '' }), {
      owner: 'ProjectsPortfolio101',
      number: 2,
    });
    assert.deepEqual(await board({ BOARD_OWNER: 'example-org', BOARD_NUMBER: '7' }), {
      owner: 'example-org',
      number: 7,
    });
  });

  test('@INFRA-14b a Status option missing on the board fails the run and writes nothing, as board.sh does', async () => {
    const pr = json('prs/pr-ready-closes-20.json');
    const client = fakeClient({ pr, items: { 20: { itemId: ITEM_ID(20), status: 'Ready' } } });
    client.getProject = async () => {
      const project = structuredClone(PROJECT);
      const status = project.fields.find((f) => f.name === 'Status');
      status.options = status.options.filter((o) => o.name !== 'In review');
      return project;
    };
    await loadScript(); // a missing script must fail with its own message, not with the one checked below
    await assert.rejects(runOnce({ mode: 'pr', env: { PR_NUMBER: '40' }, client }), /In review/);
    assert.deepEqual(writes(client), []);
  });
});

describe('@INFRA-14b PR events never move a protected card (@unit)', () => {
  for (const current of ['Needs Mohsin', 'Done']) {
    test(`@INFRA-14b A card the PR events must not touch stays where it is: Status "${current}"`, async () => {
      const { code, text, client } = await prRun({ current, draft: false });
      assert.equal(code, 0);
      assert.deepEqual(writes(client), [], 'no board change');
      assert.match(text, /protected/i);
      assert.ok(
        text.includes(current),
        `the output names the Status "${current}" it protects:\n${text}`,
      );
    });
  }

  test('@INFRA-14b a draft PR does not move a protected card either', async () => {
    for (const current of ['Needs Mohsin', 'Done']) {
      const { code, client } = await prRun({ current, draft: true });
      assert.equal(code, 0);
      assert.deepEqual(writes(client), [], `draft PR, Status "${current}"`);
    }
  });

  test('@INFRA-14b decidePrMove and targetStatus agree with the table of the story', async () => {
    const { decidePrMove, targetStatus, PROTECTED_STATUSES } = await loadScript();
    assert.deepEqual(
      [...PROTECTED_STATUSES].sort((a, b) => a.localeCompare(b)),
      ['Done', 'Needs Mohsin'],
    );
    assert.equal(targetStatus(true), 'In progress');
    assert.equal(targetStatus(false), 'In review');
    assert.deepEqual(decidePrMove({ current: 'Ready', isDraft: true }), {
      action: 'move',
      status: 'In progress',
    });
    assert.deepEqual(decidePrMove({ current: null, isDraft: false }), {
      action: 'move',
      status: 'In review',
    });
    for (const current of PROTECTED_STATUSES) {
      assert.equal(decidePrMove({ current, isDraft: false }).action, 'none');
      assert.equal(decidePrMove({ current, isDraft: true }).reason, 'protected-status');
    }
  });
});

describe('@INFRA-14b The needs-mohsin label moves the issue to Needs Mohsin (@unit)', () => {
  const labelRun = ({ labelName = 'needs-mohsin', status = 'In review', onBoard = true }) => {
    const items = onBoard ? { 20: { itemId: ITEM_ID(20), status } } : {};
    return runOnce({
      mode: 'label',
      env: { ISSUE_NUMBER: '20', LABEL_NAME: labelName },
      client: fakeClient({ items }),
    });
  };

  test('@INFRA-14b The needs-mohsin label moves the issue to Needs Mohsin', async () => {
    const { code, client } = await labelRun({});
    assert.equal(code, 0);
    assert.deepEqual(writes(client), [
      {
        method: 'setStatus',
        args: {
          projectId: PROJECT.id,
          itemId: ITEM_ID(20),
          fieldId: STATUS_FIELD.id,
          optionId: optionId('Needs Mohsin'),
        },
      },
    ]);
  });

  test('@INFRA-14b any other label is ignored and writes nothing', async () => {
    const { code, client } = await labelRun({ labelName: 'security' });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), []);
  });

  test('@INFRA-14b the label does nothing when the Status is Done', async () => {
    const { code, client } = await labelRun({ status: 'Done' });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), []);
  });

  test('@INFRA-14b the label on an issue that is not on the board is not an error and adds nothing', async () => {
    const { code, text, client } = await labelRun({ onBoard: false });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), []);
    assert.match(text, /not-on-board/);
  });
});

describe('@INFRA-14b Nothing to move is not an error (@unit)', () => {
  test('@INFRA-14b Nothing to move is not an error: a PR with no closing line (no-linked-issue)', async () => {
    for (const prFile of ['pr-ready-no-closing.json', 'pr-draft-no-closing.json']) {
      const { code, text, client } = await prRun({ current: 'Ready', prFile });
      assert.equal(code, 0, prFile);
      assert.deepEqual(writes(client), [], prFile);
      assert.match(text, /no-linked-issue/, prFile);
    }
  });

  test('@INFRA-14b Nothing to move is not an error: a PR whose linked issue is not on the board (not-on-board)', async () => {
    const { code, text, client } = await prRun({ current: null, draft: false });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), []);
    assert.match(text, /not-on-board/);
  });
});

describe('@INFRA-14b Closing an issue clears blocked only when every dependency is closed (@unit)', () => {
  const closing = ({ candidates, issues, closed = '10' }) =>
    runOnce({
      mode: 'unblock',
      env: { ISSUE_NUMBER: closed },
      client: fakeClient({ blocked: candidates, issues }),
    });
  const blockedIssue30 = issue(30, 'open', ['blocked', 'story'], body('depends-10-11'));

  test('@INFRA-14b Closing an issue clears blocked when every dependency is closed', async () => {
    const { code, client } = await closing({
      candidates: [blockedIssue30],
      issues: { 10: issue(10, 'closed', [], ''), 11: issue(11, 'closed', [], '') },
    });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), [
      { method: 'removeLabel', args: { repo: REPO, number: 30, label: 'blocked' } },
    ]);
    assert.deepEqual(
      client.calls.find((c) => c.method === 'listOpenIssuesWithLabel').args,
      { repo: REPO, label: 'blocked' },
      'candidates come from the open issues that carry the label',
    );
  });

  test('@INFRA-14b Closing an issue keeps blocked while a dependency is still open', async () => {
    const { code, text, client } = await closing({
      candidates: [blockedIssue30],
      issues: { 10: issue(10, 'closed', [], ''), 11: issue(11, 'open', [], '') },
    });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), [], 'no label removed');
    const line = text.split('\n').find((l) => l.includes('dependency-open'));
    assert.ok(line, `the output names the reason dependency-open:\n${text}`);
    assert.match(line, /#11\b/);
    assert.doesNotMatch(line, /#10\b/, 'the closed dependency is not named as open');
  });

  test('@INFRA-14b only an open blocked issue that names the closed issue on its Depends on line is cleared', async () => {
    const { code, client } = await closing({
      candidates: [
        blockedIssue30,
        issue(31, 'open', ['blocked'], body('depends-12')), // does not name #10
        issue(32, 'closed', ['blocked'], body('depends-10-11')), // already closed
        issue(33, 'open', ['blocked'], body('no-depends-line')), // mentions #10 outside the line
        issue(34, 'open', ['blocked'], body('depends-none')), // no dependency at all
      ],
      issues: { 10: issue(10, 'closed', [], ''), 11: issue(11, 'closed', [], '') },
    });
    assert.equal(code, 0);
    assert.deepEqual(
      writes(client).map((c) => c.args.number),
      [30],
    );
  });

  test('@INFRA-14b every open blocked issue whose dependencies are all closed is cleared, not only the first', async () => {
    const second = issue(35, 'open', ['blocked'], body('depends-10-11'));
    const { client } = await closing({
      candidates: [blockedIssue30, second],
      issues: { 10: issue(10, 'closed', [], ''), 11: issue(11, 'closed', [], '') },
    });
    assert.deepEqual(
      writes(client).map((c) => c.args.number),
      [30, 35],
    );
  });

  test('@INFRA-14b parseDependencies reads the numbers on the Depends on line and nowhere else', async () => {
    const { parseDependencies } = await loadScript();
    assert.deepEqual(parseDependencies(body('depends-10-11')), [10, 11]);
    assert.deepEqual(parseDependencies(body('depends-12')), [12]);
    assert.deepEqual(parseDependencies(body('depends-none')), []);
    assert.deepEqual(parseDependencies(body('no-depends-line')), []);
    assert.deepEqual(parseDependencies(null), []);
    // The story's own line: every #<number> on it counts, prose included (a closed one never keeps the label).
    assert.deepEqual(parseDependencies(body('depends-none-open')), [260]);
  });
});

describe('@INFRA-14b A PR event does not move an issue that carries needs-mohsin (@unit @security)', () => {
  /** A PR event for PR #40 closing #20 (and #21 when two) with the given label lists per read of each issue. */
  const withLabels = ({ current, draft, labelReads, prFile, items }) => {
    const pr = json(
      `prs/${prFile ?? (draft ? 'pr-draft-closes-20.json' : 'pr-ready-closes-20.json')}`,
    );
    return runOnce({
      mode: 'pr',
      env: { PR_NUMBER: '40' },
      client: fakeClient({
        pr,
        items: items ?? { 20: { itemId: ITEM_ID(20), status: current } },
        labelReads,
      }),
    });
  };

  for (const current of ['Backlog', 'Ready', 'In progress', 'In review', null]) {
    test(`@INFRA-14b a PR event does not move an issue with the needs-mohsin label: Status ${JSON.stringify(current)}`, async () => {
      for (const draft of [true, false]) {
        const { code, text, client } = await withLabels({
          current,
          draft,
          labelReads: { 20: [['story', 'needs-mohsin']] },
        });
        const where = `draft ${draft}`;
        assert.equal(code, 0, where);
        assert.deepEqual(writes(client), [], `${where}: no board change`);
        assert.match(text, /protected/i, `${where}: the output says the card is protected`);
        assert.match(text, /needs-mohsin/, `${where}: the output names the label:\n${text}`);
        assert.match(text, /#20\b/, `${where}: the output names the issue`);
      }
    });
  }

  test('@INFRA-14b the needs-mohsin label that appears between the first read and the write still protects the card', async () => {
    const { code, text, client } = await withLabels({
      current: 'Ready',
      draft: false,
      // The first read sees no label; the second, just before the write, does.
      labelReads: { 20: [['story'], ['story', 'needs-mohsin']] },
    });
    assert.equal(code, 0);
    assert.deepEqual(writes(client), [], 'the late label stops the write');
    assert.match(text, /protected/i);
    assert.match(text, /needs-mohsin/);
  });

  test('@INFRA-14b without the label the card moves, and the labels were read again before the write', async () => {
    const { code, client } = await withLabels({
      current: 'Ready',
      draft: false,
      labelReads: { 20: [['story'], ['story', 'security']] },
    });
    assert.equal(code, 0);
    assert.equal(writes(client).length, 1, 'other labels do not protect the card');
    const reads = client.calls.flatMap((c, i) => (c.method === 'getIssue' ? [i] : []));
    const write = client.calls.findIndex((c) => c.method === 'setStatus');
    assert.ok(reads.length >= 2, `the labels are read at least twice, got ${reads.length}`);
    assert.ok(Math.max(...reads) < write, 'the last label read comes before the write');
  });

  test('@INFRA-14b a PR that closes two issues protects only the one that carries the label', async () => {
    const { code, client } = await withLabels({
      prFile: 'pr-ready-closes-20-and-21.json',
      items: {
        20: { itemId: ITEM_ID(20), status: 'Ready' },
        21: { itemId: ITEM_ID(21), status: 'Ready' },
      },
      labelReads: { 20: [['needs-mohsin']], 21: [['story']] },
    });
    assert.equal(code, 0);
    assert.deepEqual(
      writes(client).map((c) => [c.args.itemId, c.args.optionId]),
      [[ITEM_ID(21), optionId('In review')]],
    );
  });
});

describe('@INFRA-14b A card that already has the target Status is not written again (@unit)', () => {
  const rows = [
    { current: 'In review', draft: false },
    { current: 'In progress', draft: true },
  ];
  for (const { current, draft } of rows) {
    test(`@INFRA-14b a PR event makes no write when the card is already "${current}" (draft ${draft})`, async () => {
      const { code, client } = await prRun({ current, draft });
      assert.equal(code, 0);
      assert.deepEqual(
        client.calls.filter((c) => c.method === 'setStatus'),
        [],
        'no setStatus call',
      );
    });
  }

  test('@INFRA-14b the needs-mohsin label makes no write when the card is already in Needs Mohsin', async () => {
    const client = fakeClient({ items: { 20: { itemId: ITEM_ID(20), status: 'Needs Mohsin' } } });
    const { code } = await runOnce({
      mode: 'label',
      env: { ISSUE_NUMBER: '20', LABEL_NAME: 'needs-mohsin' },
      client,
    });
    assert.equal(code, 0);
    assert.deepEqual(
      client.calls.filter((c) => c.method === 'setStatus'),
      [],
      'no setStatus call',
    );
  });
});

describe('@INFRA-14b A blocked label that is already gone is done, not a failure (@unit)', () => {
  const gone = (number) =>
    Object.assign(new Error(`gh api failed: gh: Label does not exist (HTTP 404) for #${number}`), {
      status: 404,
    });
  const twoBlocked = [
    issue(30, 'open', ['blocked'], body('depends-10-11')),
    issue(35, 'open', ['blocked'], body('depends-10-11')),
  ];
  const closedBoth = { 10: issue(10, 'closed', [], ''), 11: issue(11, 'closed', [], '') };

  test('@INFRA-14b removeLabel answering 404 ends the run successfully and the next issue is still cleared', async () => {
    const client = fakeClient({
      blocked: twoBlocked,
      issues: closedBoth,
      removeLabelErrors: { 30: gone(30) },
    });
    const { code, text } = await runOnce({ mode: 'unblock', env: { ISSUE_NUMBER: '10' }, client });
    assert.equal(code, 0);
    assert.deepEqual(
      writes(client).map((c) => c.args.number),
      [30, 35],
      'both removals were tried',
    );
    assert.match(text, /#30\b/, 'the output names the issue whose label was already gone');
  });

  test('@INFRA-14b any other removeLabel failure still fails the run', async () => {
    const forbidden = Object.assign(
      new Error('gh api failed: Resource not accessible (HTTP 403)'),
      {
        status: 403,
      },
    );
    const client = fakeClient({
      blocked: twoBlocked,
      issues: closedBoth,
      removeLabelErrors: { 30: forbidden },
    });
    await loadScript();
    await assert.rejects(
      runOnce({ mode: 'unblock', env: { ISSUE_NUMBER: '10' }, client }),
      /HTTP 403/,
    );
  });
});

describe('@INFRA-14b The board credential is optional and never printed (@unit @security)', () => {
  test('@INFRA-14b Without the board credential the automation skips and does not fail', async () => {
    const pr = json('prs/pr-ready-closes-20.json');
    for (const mode of ['pr', 'label']) {
      for (const env of [{ GH_TOKEN: undefined }, { GH_TOKEN: '' }]) {
        const client = fakeClient({ pr, items: { 20: { itemId: ITEM_ID(20), status: 'Ready' } } });
        const where = `${mode} with GH_TOKEN ${JSON.stringify(env.GH_TOKEN)}`;
        const { code, text } = await runOnce({
          mode,
          env: { PR_NUMBER: '40', ISSUE_NUMBER: '20', LABEL_NAME: 'needs-mohsin', ...env },
          client,
        });
        assert.equal(code, 0, where);
        assert.deepEqual(client.calls, [], `${where}: no board call at all`);
        assert.match(text, /board credential is missing/i, where);
      }
    }
  });

  test('@INFRA-14b the token never appears in the output, on success or on a skipped run', async () => {
    const pr = json('prs/pr-ready-closes-20.json');
    const items = { 20: { itemId: ITEM_ID(20), status: 'Ready' } };
    const moved = await runOnce({
      mode: 'pr',
      env: { PR_NUMBER: '40' },
      client: fakeClient({ pr, items }),
    });
    const protectedCard = await prRun({ current: 'Done', draft: false });
    const unblocked = await runOnce({
      mode: 'unblock',
      env: { ISSUE_NUMBER: '10' },
      client: fakeClient({
        blocked: [issue(30, 'open', ['blocked'], body('depends-10-11'))],
        issues: { 10: issue(10, 'closed', [], ''), 11: issue(11, 'open', [], '') },
      }),
    });
    for (const result of [moved, protectedCard, unblocked]) {
      assert.ok(result.out.length > 0, 'the run says something');
      assert.ok(!result.text.includes(TOKEN), `the output holds the token:\n${result.text}`);
    }
  });
});
