// INFRA-14b client tests (@unit, @security): the real `gh` client of scripts/board-automation.mjs
// (createGhClient, issue #263), tested through its injected `exec` seam. No process starts and there is no
// network: a fake exec records the exact argument list each of the seven client methods hands to `gh` and
// answers with canned output, so what is proved is the command line GitHub would receive.
// Why it matters: a wrong flag changes the request silently. `gh api` sends a POST as soon as a field is given,
// so a list request without `--method GET` would create something; `-F` reads a value as a number, file or
// boolean, so an ID passed with it can be mangled; a label name with a space or slash must be URL-encoded in
// the DELETE path; and a PR can close an issue of another repository whose number means something else here.
// Run: node --test tests/infra/INFRA-14b.client.test.mjs
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'board-automation.mjs');
const REPO = 'example-org/helpdesk';

/**
 * A fake `exec` that records every call as { file, args, options } and answers by `handler(args)`: a string or
 * object is the stdout of a successful `gh`; a thrown error is a failed `gh`.
 */
function fakeExec(handler) {
  const calls = [];
  const exec = async (file, args, options) => {
    calls.push({ file, args, options });
    const answer = handler(args);
    return { stdout: typeof answer === 'string' ? answer : JSON.stringify(answer) };
  };
  return { exec, calls };
}

/** A failed `gh` as Node reports it: a generic message and the CLI's own text on stderr. */
const ghFailure = (stderr) =>
  Object.assign(new Error('Command failed: gh api'), { stderr, code: 1 });

/** Builds the client on a fake exec and returns both. */
async function clientOn(handler) {
  const { createGhClient } = await import(pathToFileURL(SCRIPT).href);
  const fake = fakeExec(handler);
  return { client: createGhClient({ exec: fake.exec }), calls: fake.calls };
}

/**
 * Reads the argument list of a `gh api graphql` call into { query, fields }, where each field is
 * { flag, value }. Fails when the list is not `api graphql` followed by -f/-F name=value pairs only.
 */
function graphqlCall(call) {
  assert.equal(call.file, 'gh');
  assert.deepEqual(call.args.slice(0, 2), ['api', 'graphql']);
  const rest = call.args.slice(2);
  assert.equal(rest.length % 2, 0, `flags come in pairs: ${rest}`);
  const fields = {};
  for (let i = 0; i < rest.length; i += 2) {
    assert.ok(['-f', '-F'].includes(rest[i]), `only -f and -F are expected, got ${rest[i]}`);
    const at = rest[i + 1].indexOf('=');
    fields[rest[i + 1].slice(0, at)] = { flag: rest[i], value: rest[i + 1].slice(at + 1) };
  }
  assert.equal(fields.query?.flag, '-f', 'the query is sent as text with -f');
  const { query, ...variables } = fields;
  return { query: query.value, fields: variables };
}

/** The value after a flag in an argument list, or undefined. */
const after = (args, flag) => args[args.indexOf(flag) + 1];

/** The `-f`/`-F` pair `name=value` is present with exactly this flag. */
const hasField = (args, flag, pair) => args.some((a, i) => a === flag && args[i + 1] === pair);

describe('@INFRA-14b The gh client builds the command line for each call (@unit)', () => {
  test('@INFRA-14b getProject: owner as text, number as a number, the Status field and options come back by name', async () => {
    const { client, calls } = await clientOn(() => ({
      data: {
        organization: {
          projectV2: {
            id: 'PVT_example',
            fields: {
              nodes: [
                {}, // a field type the query has no fragment for comes back as an empty object
                {
                  id: 'F_status',
                  name: 'Status',
                  options: [
                    { id: 'O_1', name: 'Ready' },
                    { id: 'O_2', name: 'In review' },
                  ],
                },
              ],
            },
          },
        },
      },
    }));
    const project = await client.getProject({ owner: 'example-board-org', number: 2 });
    assert.equal(calls.length, 1);
    const { query, fields } = graphqlCall(calls[0]);
    assert.deepEqual(fields, {
      owner: { flag: '-f', value: 'example-board-org' },
      number: { flag: '-F', value: '2' },
    });
    assert.match(query, /\$number:\s*Int!/, 'the number is declared as an Int');
    assert.match(query, /\$owner:\s*String!/);
    assert.match(query, /projectV2\(number:\s*\$number\)/);
    assert.deepEqual(project, {
      id: 'PVT_example',
      fields: [
        {
          id: 'F_status',
          name: 'Status',
          options: [
            { id: 'O_1', name: 'Ready' },
            { id: 'O_2', name: 'In review' },
          ],
        },
      ],
    });
  });

  test('@INFRA-14b getProject: a missing project and a GraphQL error are failures that say so', async () => {
    const missing = await clientOn(() => ({ data: { organization: { projectV2: null } } }));
    await assert.rejects(
      missing.client.getProject({ owner: 'example-board-org', number: 2 }),
      /cannot read project 2 of example-board-org/,
    );
    const refused = await clientOn(() => ({
      data: null,
      errors: [{ message: 'Resource not accessible by integration' }, { message: 'second' }],
    }));
    await assert.rejects(
      refused.client.getProject({ owner: 'example-board-org', number: 2 }),
      /GraphQL: Resource not accessible by integration; second/,
    );
  });

  test('@INFRA-14b getPullRequest: owner and name as text, the PR number as a number', async () => {
    const { client, calls } = await clientOn(() => ({
      data: {
        repository: {
          pullRequest: { number: 40, isDraft: true, closingIssuesReferences: { nodes: [] } },
        },
      },
    }));
    const pr = await client.getPullRequest({ repo: REPO, number: 40 });
    const { query, fields } = graphqlCall(calls[0]);
    assert.deepEqual(fields, {
      owner: { flag: '-f', value: 'example-org' },
      name: { flag: '-f', value: 'helpdesk' },
      number: { flag: '-F', value: '40' },
    });
    assert.match(query, /isDraft/);
    assert.match(query, /closingIssuesReferences/);
    assert.deepEqual(pr, { number: 40, isDraft: true, closingIssues: [] });
  });

  test('@INFRA-14b getPullRequest: a closing issue of another repository is dropped, the same repository is kept whatever its case', async () => {
    const node = (number, nameWithOwner) => ({ number, repository: { nameWithOwner } });
    const { client } = await clientOn(() => ({
      data: {
        repository: {
          pullRequest: {
            number: 40,
            isDraft: false,
            closingIssuesReferences: {
              nodes: [
                node(20, 'Example-Org/Helpdesk'),
                node(7, 'example-org/other-repo'),
                node(8, 'other-org/helpdesk'),
                node(21, 'example-org/helpdesk'),
              ],
            },
          },
        },
      },
    }));
    const pr = await client.getPullRequest({ repo: REPO, number: 40 });
    assert.deepEqual(pr.closingIssues, [{ number: 20 }, { number: 21 }]);
  });

  test('@INFRA-14b getPullRequest: a PR that cannot be read is a failure', async () => {
    const { client } = await clientOn(() => ({ data: { repository: { pullRequest: null } } }));
    await assert.rejects(client.getPullRequest({ repo: REPO, number: 40 }), /cannot read PR #40/);
  });

  test('@INFRA-14b getBoardItem: the repository owner and name as text, the issue number as a number', async () => {
    const { client, calls } = await clientOn(() => ({
      data: { repository: { issue: { projectItems: { nodes: [] } } } },
    }));
    await client.getBoardItem({
      owner: 'example-board-org',
      number: 2,
      repo: REPO,
      issueNumber: 20,
    });
    const { query, fields } = graphqlCall(calls[0]);
    assert.deepEqual(fields, {
      owner: { flag: '-f', value: 'example-org' },
      name: { flag: '-f', value: 'helpdesk' },
      issue: { flag: '-F', value: '20' },
    });
    assert.match(query, /\$issue:\s*Int!/);
    assert.match(query, /fieldValueByName\(name:\s*"Status"\)/);
  });

  test('@INFRA-14b getBoardItem: picks the item of this board by project number and owner, and reads its Status', async () => {
    const item = (id, number, login, status) => ({
      id,
      project: { number, owner: { login } },
      fieldValueByName: status === undefined ? null : { name: status },
    });
    const nodes = [
      item('PVTI_other_number', 3, 'example-board-org', 'Done'),
      item('PVTI_other_owner', 2, 'someone-else', 'Done'),
      item('PVTI_ours', 2, 'Example-Board-Org', 'In review'),
    ];
    const { client } = await clientOn(() => ({
      data: { repository: { issue: { projectItems: { nodes } } } },
    }));
    const found = await client.getBoardItem({
      owner: 'example-board-org',
      number: 2,
      repo: REPO,
      issueNumber: 20,
    });
    assert.deepEqual(found, { itemId: 'PVTI_ours', status: 'In review' });
  });

  test('@INFRA-14b getBoardItem: no item on this board is null, no Status value is null, an unreadable issue fails', async () => {
    const address = { owner: 'example-board-org', number: 2, repo: REPO, issueNumber: 20 };
    const nodesOf = (nodes) => ({ data: { repository: { issue: { projectItems: { nodes } } } } });
    const none = await clientOn(() =>
      nodesOf([{ id: 'PVTI_x', project: { number: 9, owner: { login: 'example-board-org' } } }]),
    );
    assert.equal(await none.client.getBoardItem(address), null);
    const noStatus = await clientOn(() =>
      nodesOf([
        {
          id: 'PVTI_ours',
          project: { number: 2, owner: { login: 'example-board-org' } },
          fieldValueByName: null,
        },
      ]),
    );
    assert.deepEqual(await noStatus.client.getBoardItem(address), {
      itemId: 'PVTI_ours',
      status: null,
    });
    const unreadable = await clientOn(() => ({ data: { repository: { issue: null } } }));
    await assert.rejects(unreadable.client.getBoardItem(address), /cannot read issue #20/);
  });

  test('@INFRA-14b setStatus: every ID is sent as text with -f, even one that looks like a number', async () => {
    const { client, calls } = await clientOn(() => ({
      data: { updateProjectV2ItemFieldValue: { projectV2Item: { id: 'PVTI_x' } } },
    }));
    await client.setStatus({
      projectId: 'PVT_example',
      itemId: '12345',
      fieldId: 'PVTSSF_example',
      optionId: '98765',
    });
    assert.equal(calls.length, 1);
    const { query, fields } = graphqlCall(calls[0]);
    assert.deepEqual(fields, {
      project: { flag: '-f', value: 'PVT_example' },
      item: { flag: '-f', value: '12345' },
      field: { flag: '-f', value: 'PVTSSF_example' },
      option: { flag: '-f', value: '98765' },
    });
    assert.match(query, /^\s*mutation\b/);
    assert.match(query, /updateProjectV2ItemFieldValue/);
    assert.match(query, /singleSelectOptionId:\s*\$option/);
  });

  test('@INFRA-14b getIssue: a GET of the issue, labels read as names, a missing body as an empty string', async () => {
    const { client, calls } = await clientOn(() => ({
      number: 20,
      state: 'closed',
      labels: [{ name: 'story' }, 'blocked'],
      body: null,
    }));
    const found = await client.getIssue({ repo: REPO, number: 20 });
    assert.deepEqual(calls[0].args, ['api', '--method', 'GET', `repos/${REPO}/issues/20`]);
    assert.deepEqual(found, {
      number: 20,
      state: 'closed',
      labels: ['story', 'blocked'],
      body: '',
    });
  });

  test('@INFRA-14b listOpenIssuesWithLabel: GET with --paginate and --jq, state and label as text, per_page as a number', async () => {
    const lines = [
      { number: 30, state: 'open', labels: ['blocked', 'story'], body: 'Depends on: #10\n\nmore' },
      { number: 31, state: 'open', labels: ['blocked'], body: null },
    ];
    const { client, calls } = await clientOn(
      () => `${lines.map((l) => JSON.stringify(l)).join('\n')}\n\n`,
    );
    const found = await client.listOpenIssuesWithLabel({ repo: REPO, label: 'blocked' });
    const { file, args } = calls[0];
    assert.equal(file, 'gh');
    assert.deepEqual(args.slice(0, 2), ['api', '--method'], 'the call starts with api --method');
    assert.equal(
      after(args, '--method'),
      'GET',
      'with a field present gh would POST; --method GET keeps it a read',
    );
    assert.ok(args.includes('--paginate'), 'every page is read, not only the first');
    assert.ok(args.includes(`repos/${REPO}/issues`), 'the issues endpoint of the repository');
    assert.ok(hasField(args, '-f', 'state=open'), 'state=open as text');
    assert.ok(hasField(args, '-f', 'labels=blocked'), 'the label as text');
    assert.ok(hasField(args, '-F', 'per_page=100'), 'per_page as a number');
    const filter = after(args, '--jq');
    assert.ok(filter, '--jq is followed by a filter');
    assert.match(filter, /has\(\s*"pull_request"\s*\)/, 'pull requests are filtered out');
    assert.deepEqual(found, [
      { number: 30, state: 'open', labels: ['blocked', 'story'], body: 'Depends on: #10\n\nmore' },
      { number: 31, state: 'open', labels: ['blocked'], body: '' },
    ]);
  });

  test('@INFRA-14b listOpenIssuesWithLabel: no issue is an empty list', async () => {
    const { client } = await clientOn(() => '');
    assert.deepEqual(await client.listOpenIssuesWithLabel({ repo: REPO, label: 'blocked' }), []);
  });

  test('@INFRA-14b removeLabel: a DELETE with the label URL-encoded in the path', async () => {
    const { client, calls } = await clientOn(() => '');
    await client.removeLabel({ repo: REPO, number: 30, label: 'blocked' });
    assert.deepEqual(calls[0].args, [
      'api',
      '--method',
      'DELETE',
      `repos/${REPO}/issues/30/labels/blocked`,
    ]);
    await client.removeLabel({ repo: REPO, number: 31, label: 'needs mohsin/x?#' });
    assert.equal(
      calls[1].args.at(-1),
      `repos/${REPO}/issues/31/labels/needs%20mohsin%2Fx%3F%23`,
      'space, slash, question mark and hash cannot change the path or start a query',
    );
  });
});

describe('@INFRA-14b The gh client treats a label that is already gone as done and every other failure as one (@unit)', () => {
  test('@INFRA-14b removeLabel answering HTTP 404 ends successfully', async () => {
    const { client, calls } = await clientOn(() => {
      throw ghFailure('gh: Label does not exist (HTTP 404)');
    });
    await client.removeLabel({ repo: REPO, number: 30, label: 'blocked' });
    assert.equal(calls.length, 1, 'one request, no retry');
  });

  test('@INFRA-14b removeLabel answering any other error still fails and carries the CLI message', async () => {
    for (const stderr of [
      'gh: Resource not accessible by integration (HTTP 403)',
      'gh: Server Error (HTTP 500)',
      'gh: Bad credentials (HTTP 401)',
    ]) {
      const { client } = await clientOn(() => {
        throw ghFailure(stderr);
      });
      await assert.rejects(
        client.removeLabel({ repo: REPO, number: 30, label: 'blocked' }),
        new RegExp(stderr.match(/HTTP \d+/)[0]),
        stderr,
      );
    }
  });

  test('@INFRA-14b a failed read carries the CLI message, and a 404 on a read is still a failure', async () => {
    const { client } = await clientOn(() => {
      throw ghFailure('gh: Not Found (HTTP 404)');
    });
    await assert.rejects(client.getIssue({ repo: REPO, number: 20 }), /failed: .*HTTP 404/);
    await assert.rejects(
      client.listOpenIssuesWithLabel({ repo: REPO, label: 'blocked' }),
      /failed: .*HTTP 404/,
    );
  });

  test('@INFRA-14b gh is started with an argument list and without a shell', async () => {
    const { client, calls } = await clientOn((args) =>
      args[1] === 'graphql'
        ? { data: { repository: { issue: { projectItems: { nodes: [] } } } } }
        : '',
    );
    await client.getBoardItem({
      owner: 'example-board-org',
      number: 2,
      repo: REPO,
      issueNumber: 20,
    });
    await client.removeLabel({ repo: REPO, number: 30, label: 'a; echo hacked' });
    for (const call of calls) {
      assert.equal(call.file, 'gh');
      assert.ok(Array.isArray(call.args));
      assert.ok(!call.options?.shell, 'no shell');
      assert.equal(call.options?.env, undefined, 'the token stays in the process environment only');
    }
  });
});
