// Moves story cards on the "Helpdesk build" project board and clears the `blocked` label (INFRA-14b, issue #263).
// Pure decision functions plus a thin CLI: `node scripts/board-automation.mjs pr|label|unblock`. Node built-ins
// and the `gh` CLI only; no new dependency. Run by .github/workflows/board.yml; scripts/board.sh stays the
// orchestrator's manual fallback and this file must agree with it (INFRA-14b.parity.test.mjs checks that).
//
// What each mode does, with the values the workflow passes through the environment:
//   pr       a PR opened, reopened or changed draft state. Reads the PR's draft flag and the issues it closes
//            from the API when the job runs, then sets each card to "In progress" (draft) or "In review".
//            A card is left alone when its Status is protected or its issue carries the label `needs-mohsin`.
//            Env: GH_TOKEN, GITHUB_REPOSITORY, PR_NUMBER.
//   label    a label was added to an issue. Only `needs-mohsin` acts: the card goes to "Needs Mohsin".
//            Env: GH_TOKEN, GITHUB_REPOSITORY, ISSUE_NUMBER, LABEL_NAME.
//   unblock  an issue closed. Every open issue labelled `blocked` whose `**Depends on:**` line names it, and
//            whose dependencies are all closed now, loses the label. Env: GH_TOKEN, GITHUB_REPOSITORY, ISSUE_NUMBER.
//   Optional for pr and label: BOARD_OWNER and BOARD_NUMBER (empty means unset, as an unset repository variable
//   reaches a workflow as an empty string).
//
// Security decisions (read before editing):
//  - GH_TOKEN is the board GitHub App's installation token in modes pr and label. If it is empty, the run says
//    so and ends successfully without a single API call (no credential on this run, for example a fork PR).
//    In mode unblock it is the workflow's own GITHUB_TOKEN; the board is never touched.
//  - Issue and PR text and label names are untrusted. They are only compared, never run. `gh` is started with an
//    argument list (no shell), the repository name and numbers are validated before they enter a URL, and
//    a label name is written to the log as a JSON string so that no output line can start with "::"
//    (GitHub Actions reads workflow commands from stdout).
//  - No project, field or option ID is stored here: they are found by name at run time, as scripts/board.sh does.
//  - The token is never printed.

import { execFile } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

/** The Status options of the board, equal to those scripts/board.sh accepts. */
export const STATUS_NAMES = Object.freeze([
  'Backlog',
  'Ready',
  'In progress',
  'In review',
  'Needs Mohsin',
  'Done',
]);

/**
 * Statuses a PR event never moves a card out of: Mohsin's daily check is the Needs Mohsin column, and Done
 * is final. The orchestrator or Mohsin moves those cards (story INFRA-14b, decision of 14 Dec 2026).
 */
export const PROTECTED_STATUSES = Object.freeze(['Needs Mohsin', 'Done']);

/** The organisation that owns the board, unless the repository variable BOARD_OWNER says otherwise. */
export const DEFAULT_BOARD_OWNER = 'ProjectsPortfolio101';

/** The project number of the board, unless the repository variable BOARD_NUMBER says otherwise. */
export const DEFAULT_BOARD_NUMBER = 2;

const NEEDS_MOHSIN_LABEL = 'needs-mohsin';
const BLOCKED_LABEL = 'blocked';
/** The HTTP status of a label that is already gone. */
const GONE = 404;
const MODES = Object.freeze(['pr', 'label', 'unblock']);

/**
 * The Status a PR's draft state asks for: a draft means work is going on, a ready PR means it is in review.
 *
 * @param {boolean} isDraft the PR's draft flag, read from the API when the job runs.
 * @returns {string} "In progress" for a draft, "In review" otherwise.
 */
export function targetStatus(isDraft) {
  return isDraft ? 'In progress' : 'In review';
}

/**
 * Decides what a PR event does to one card.
 *
 * @param {{ current: string | null, isDraft: boolean }} input the card's current Status name (null when none
 *   is set) and the PR's draft flag.
 * @returns {{ action: 'move', status: string } | { action: 'none', reason: 'protected-status' }} a move to the
 *   target Status, or no change when the card sits in a protected Status.
 */
export function decidePrMove({ current, isDraft }) {
  if (current !== null && PROTECTED_STATUSES.includes(current)) {
    return { action: 'none', reason: 'protected-status' };
  }
  return { action: 'move', status: targetStatus(isDraft) };
}

/**
 * Reads the issues an issue body depends on: every `#<number>` on its `**Depends on:**` line (story
 * template). Numbers elsewhere in the body do not count. A line like "none open (#260 merged)" yields [260]:
 * a closed one never keeps the label, so listing it is harmless.
 *
 * @param {string | null | undefined} body the issue body.
 * @returns {number[]} the dependency numbers in order of appearance; empty for no body, no such line, or a
 *   line without a number.
 */
export function parseDependencies(body) {
  const line = /^[ \t]*(?:[-*][ \t]+)?\*\*Depends on:\*\*(.*)$/im.exec(body ?? '');
  if (!line) return [];
  return [...line[1].matchAll(/#(\d+)/g)].map((match) => Number(match[1]));
}

/**
 * Reads the board address from the environment.
 *
 * @param {Record<string, string | undefined>} env process environment.
 * @returns {{ owner: string, number: number }} BOARD_OWNER and BOARD_NUMBER, or the defaults when empty or unset.
 * @throws {Error} when BOARD_NUMBER is set but is not a positive whole number.
 */
function boardAddress(env) {
  const owner = env.BOARD_OWNER?.trim() || DEFAULT_BOARD_OWNER;
  const raw = env.BOARD_NUMBER?.trim();
  if (!raw) return { owner, number: DEFAULT_BOARD_NUMBER };
  if (!/^[1-9]\d*$/.test(raw)) throw new Error('BOARD_NUMBER must be a positive whole number');
  return { owner, number: Number(raw) };
}

/**
 * Reads GITHUB_REPOSITORY, which goes into API paths, so its shape is checked first.
 *
 * @param {Record<string, string | undefined>} env process environment.
 * @returns {string} "owner/name".
 * @throws {Error} when it is not of the form owner/name.
 */
function repositoryOf(env) {
  const repo = env.GITHUB_REPOSITORY ?? '';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('GITHUB_REPOSITORY must be owner/name');
  return repo;
}

/**
 * Reads a whole number from the environment, such as PR_NUMBER.
 *
 * @param {Record<string, string | undefined>} env process environment.
 * @param {string} name the variable to read.
 * @returns {number} the number.
 * @throws {Error} when the variable is missing or not a positive whole number.
 */
function numberOf(env, name) {
  const raw = env[name] ?? '';
  if (!/^[1-9]\d*$/.test(raw)) throw new Error(`${name} must be a positive whole number`);
  return Number(raw);
}

/**
 * Finds the Status field and one option of it by name, as scripts/board.sh does; nothing is stored.
 *
 * @param {object} client the API client (see createGhClient).
 * @param {{ owner: string, number: number }} board the board address.
 * @param {string} statusName the option to find.
 * @returns {Promise<{ projectId: string, fieldId: string, optionId: string }>} the IDs setStatus needs.
 * @throws {Error} when the board has no Status field or no such option; nothing has been written by then.
 */
async function findStatusOption(client, board, statusName) {
  const project = await client.getProject(board);
  const field = project.fields.find((candidate) => candidate.name === 'Status');
  if (!field) throw new Error('the board has no Status field');
  const option = (field.options ?? []).find((candidate) => candidate.name === statusName);
  if (!option) throw new Error(`the Status field has no option "${statusName}"`);
  return { projectId: project.id, fieldId: field.id, optionId: option.id };
}

/**
 * Mode pr: moves the card of every issue the PR closes.
 *
 * @param {{ env: Record<string, string | undefined>, client: object, log: (line: string) => void }} context
 * @returns {Promise<number>} 0.
 * @throws {Error} on a bad environment, a failed API call, or a missing Status option.
 */
async function runPr({ env, client, log }) {
  const repo = repositoryOf(env);
  const number = numberOf(env, 'PR_NUMBER');
  const board = boardAddress(env);
  // The draft flag and the closing issues are read now, not taken from the event: events can arrive out of
  // order, and the PR's present state is what the card should show.
  const pr = await client.getPullRequest({ repo, number });
  if (pr.closingIssues.length === 0) {
    log(`no-linked-issue: PR #${number} closes no issue, so no card moves`);
    return 0;
  }
  const wanted = targetStatus(pr.isDraft);
  /** True (and says so) when the issue carries `needs-mohsin`: that label protects a card like its Status. */
  const carriesNeedsMohsin = async (issueNumber) => {
    const { labels } = await client.getIssue({ repo, number: issueNumber });
    if (!labels.includes(NEEDS_MOHSIN_LABEL)) return false;
    log(
      `protected-label: issue #${issueNumber} carries "${NEEDS_MOHSIN_LABEL}"; PR events do not move it`,
    );
    return true;
  };
  let option = null;
  for (const { number: issueNumber } of pr.closingIssues) {
    const item = await client.getBoardItem({
      owner: board.owner,
      number: board.number,
      repo,
      issueNumber,
    });
    if (item === null) {
      log(`not-on-board: issue #${issueNumber} is not on the board, so nothing moves`);
      continue;
    }
    // Labels are read before the decision, so a card Mohsin has flagged is never touched.
    if (await carriesNeedsMohsin(issueNumber)) continue;
    const decision = decidePrMove({ current: item.status, isDraft: pr.isDraft });
    if (decision.action === 'none') {
      log(
        `${decision.reason}: issue #${issueNumber} stays in "${item.status}"; PR events do not move it`,
      );
      continue;
    }
    if (item.status === decision.status) {
      log(`no-change: issue #${issueNumber} is already in "${decision.status}"`);
      continue;
    }
    option ??= await findStatusOption(client, board, wanted);
    // Read again just before the write: the label can arrive while this job runs, and the later read wins.
    // A write after this check is still a race, but a much narrower one.
    if (await carriesNeedsMohsin(issueNumber)) continue;
    await client.setStatus({ ...option, itemId: item.itemId });
    log(
      `moved: issue #${issueNumber} from "${item.status ?? 'no Status'}" to "${decision.status}"`,
    );
  }
  return 0;
}

/**
 * Mode label: moves the card to Needs Mohsin when that label was added.
 *
 * @param {{ env: Record<string, string | undefined>, client: object, log: (line: string) => void }} context
 * @returns {Promise<number>} 0.
 * @throws {Error} on a bad environment, a failed API call, or a missing Status option.
 */
async function runLabel({ env, client, log }) {
  const repo = repositoryOf(env);
  const issueNumber = numberOf(env, 'ISSUE_NUMBER');
  const board = boardAddress(env);
  const label = env.LABEL_NAME ?? '';
  if (label !== NEEDS_MOHSIN_LABEL) {
    // JSON.stringify keeps a hostile label name on one line that cannot start with "::".
    log(`ignored: label ${JSON.stringify(label)} does not move a card`);
    return 0;
  }
  const item = await client.getBoardItem({
    owner: board.owner,
    number: board.number,
    repo,
    issueNumber,
  });
  if (item === null) {
    log(`not-on-board: issue #${issueNumber} is not on the board, so nothing moves`);
    return 0;
  }
  if (item.status === 'Done') {
    log(`protected-status: issue #${issueNumber} stays in "Done"`);
    return 0;
  }
  if (item.status === 'Needs Mohsin') {
    log(`no-change: issue #${issueNumber} is already in "Needs Mohsin"`);
    return 0;
  }
  const option = await findStatusOption(client, board, 'Needs Mohsin');
  await client.setStatus({ ...option, itemId: item.itemId });
  log(`moved: issue #${issueNumber} from "${item.status ?? 'no Status'}" to "Needs Mohsin"`);
  return 0;
}

/**
 * Mode unblock: after issue N closed, removes `blocked` from every open blocked issue that names N and has
 * no open dependency left. An open dependency keeps the label, the safe direction ("stubbed" but open counts).
 *
 * @param {{ env: Record<string, string | undefined>, client: object, log: (line: string) => void }} context
 * @returns {Promise<number>} 0.
 * @throws {Error} on a bad environment or a failed API call (a dependency that cannot be read fails the run
 *   and is visible, instead of silently keeping or clearing a label).
 */
async function runUnblock({ env, client, log }) {
  const repo = repositoryOf(env);
  const closedNumber = numberOf(env, 'ISSUE_NUMBER');
  const candidates = await client.listOpenIssuesWithLabel({ repo, label: BLOCKED_LABEL });
  // The event says this issue closed, so it is not read again; every other dependency is read once per run.
  const states = new Map([[closedNumber, 'closed']]);
  const stateOf = async (number) => {
    if (!states.has(number)) states.set(number, (await client.getIssue({ repo, number })).state);
    return states.get(number);
  };
  let named = 0;
  for (const candidate of candidates) {
    if (candidate.state !== 'open' || !candidate.labels.includes(BLOCKED_LABEL)) continue;
    const dependencies = parseDependencies(candidate.body);
    if (!dependencies.includes(closedNumber)) continue;
    named += 1;
    const stillOpen = [];
    for (const dependency of dependencies) {
      if ((await stateOf(dependency)) !== 'closed') stillOpen.push(dependency);
    }
    if (stillOpen.length > 0) {
      log(
        `dependency-open: issue #${candidate.number} keeps "${BLOCKED_LABEL}"; still open: ${stillOpen.map((n) => `#${n}`).join(', ')}`,
      );
      continue;
    }
    try {
      await client.removeLabel({ repo, number: candidate.number, label: BLOCKED_LABEL });
    } catch (error) {
      // Someone removed the label between the list and now: the aim is reached, so go on to the next issue.
      if (error?.status !== GONE) throw error;
      log(`already-unblocked: "${BLOCKED_LABEL}" was already gone from issue #${candidate.number}`);
      continue;
    }
    log(`unblocked: removed "${BLOCKED_LABEL}" from issue #${candidate.number}`);
  }
  if (named === 0) {
    log(`no-blocked-issue: no open blocked issue names #${closedNumber} as a dependency`);
  }
  return 0;
}

/**
 * Runs one mode of the board automation.
 *
 * @param {object} options
 * @param {'pr' | 'label' | 'unblock'} options.mode what to do (see the file header for each mode's env).
 * @param {Record<string, string | undefined>} options.env the environment holding GH_TOKEN and the mode's values.
 * @param {object} options.client the API client: getProject, getPullRequest, getBoardItem, setStatus,
 *   getIssue, listOpenIssuesWithLabel and removeLabel, all async (createGhClient builds the real one).
 * @param {(line: string) => void} [options.log] receives each output line; defaults to console.log.
 *   Invariant: nothing passed to it contains the token.
 * @returns {Promise<number>} 0 when the run ends successfully, including a run that skips for lack of the board
 *   credential or finds nothing to move.
 * @throws {Error} on an unknown mode, a bad environment value, a missing Status option or a failed API call, so
 *   the CLI exits non-zero and the step fails.
 */
export async function run({ mode, env, client, log = console.log }) {
  if (!MODES.includes(mode)) throw new Error(`unknown mode "${mode}"; use pr, label or unblock`);
  if (mode !== 'unblock' && !env.GH_TOKEN) {
    log('board credential is missing (GH_TOKEN is empty), so the board automation is skipped');
    return 0;
  }
  const context = { env, client, log };
  if (mode === 'pr') return runPr(context);
  if (mode === 'label') return runLabel(context);
  return runUnblock(context);
}

const execFileAsync = promisify(execFile);

/**
 * Builds the real API client on the `gh` CLI, which reads GH_TOKEN from the environment. Arguments go in a
 * list, never through a shell. A failed call throws an Error holding gh's own message.
 *
 * @param {{ exec?: (file: string, args: string[], options: object) => Promise<{ stdout: string }> }} [options]
 *   exec replaces the process runner (tests of the client only).
 * @returns {object} an object with the seven async methods run() calls.
 */
export function createGhClient({ exec = execFileAsync } = {}) {
  /** Runs `gh` and returns its standard output. */
  async function gh(args) {
    try {
      const { stdout } = await exec('gh', args, { maxBuffer: 64 * 1024 * 1024 });
      return stdout;
    } catch (error) {
      const detail = String(error.stderr ?? '').trim() || error.message;
      // The target is "graphql" or the REST path; --method and its value are not the target.
      const target = args.find(
        (arg, at) => at > 0 && !arg.startsWith('-') && args[at - 1] !== '--method',
      );
      // The HTTP status gh prints, "(HTTP 404)", travels on the error so callers can tell a gone label from a
      // real failure without matching text.
      const status = /\(HTTP (\d{3})\)/.exec(detail);
      throw Object.assign(new Error(`gh api ${target ?? ''} failed: ${detail}`), {
        status: status ? Number(status[1]) : undefined,
      });
    }
  }

  /** Runs a GraphQL query; whole numbers are sent typed (-F), everything else as text (-f). */
  async function graphql(query, variables) {
    const flags = Object.entries(variables).flatMap(([name, value]) =>
      typeof value === 'number' ? ['-F', `${name}=${value}`] : ['-f', `${name}=${value}`],
    );
    const answer = JSON.parse(await gh(['api', 'graphql', '-f', `query=${query}`, ...flags]));
    if (answer.errors?.length) {
      throw new Error(`GraphQL: ${answer.errors.map((e) => e.message).join('; ')}`);
    }
    return answer.data;
  }

  /** The issue shape run() wants, from a REST issue object. */
  const issueOf = (raw) => ({
    number: raw.number,
    state: raw.state,
    labels: raw.labels.map((label) => (typeof label === 'string' ? label : label.name)),
    body: raw.body ?? '',
  });

  return {
    async getProject({ owner, number }) {
      const data = await graphql(
        `
          query ($owner: String!, $number: Int!) {
            organization(login: $owner) {
              projectV2(number: $number) {
                id
                fields(first: 50) {
                  nodes {
                    ... on ProjectV2FieldCommon {
                      id
                      name
                    }
                    ... on ProjectV2SingleSelectField {
                      id
                      name
                      options {
                        id
                        name
                      }
                    }
                  }
                }
              }
            }
          }
        `,
        { owner, number },
      );
      const project = data.organization?.projectV2;
      if (!project) throw new Error(`cannot read project ${number} of ${owner}`);
      return { id: project.id, fields: project.fields.nodes.filter((node) => node.id) };
    },

    async getPullRequest({ repo, number }) {
      const [owner, name] = repo.split('/');
      const data = await graphql(
        `
          query ($owner: String!, $name: String!, $number: Int!) {
            repository(owner: $owner, name: $name) {
              pullRequest(number: $number) {
                number
                isDraft
                closingIssuesReferences(first: 50) {
                  nodes {
                    number
                    repository {
                      nameWithOwner
                    }
                  }
                }
              }
            }
          }
        `,
        { owner, name, number },
      );
      const pr = data.repository?.pullRequest;
      if (!pr) throw new Error(`cannot read PR #${number} of ${repo}`);
      // An issue in another repository has no card this token can find by number here, so only this
      // repository's issues count.
      const closingIssues = pr.closingIssuesReferences.nodes
        .filter((node) => node.repository.nameWithOwner.toLowerCase() === repo.toLowerCase())
        .map((node) => ({ number: node.number }));
      return { number: pr.number, isDraft: pr.isDraft, closingIssues };
    },

    async getBoardItem({ owner, number, repo, issueNumber }) {
      const [repoOwner, name] = repo.split('/');
      const data = await graphql(
        `
          query ($owner: String!, $name: String!, $issue: Int!) {
            repository(owner: $owner, name: $name) {
              issue(number: $issue) {
                projectItems(first: 20) {
                  nodes {
                    id
                    project {
                      number
                      owner {
                        ... on Organization {
                          login
                        }
                        ... on User {
                          login
                        }
                      }
                    }
                    fieldValueByName(name: "Status") {
                      ... on ProjectV2ItemFieldSingleSelectValue {
                        name
                      }
                    }
                  }
                }
              }
            }
          }
        `,
        { owner: repoOwner, name, issue: issueNumber },
      );
      const nodes = data.repository?.issue?.projectItems.nodes;
      if (!nodes) throw new Error(`cannot read issue #${issueNumber} of ${repo}`);
      const item = nodes.find(
        (node) =>
          node.project.number === number &&
          node.project.owner?.login?.toLowerCase() === owner.toLowerCase(),
      );
      return item ? { itemId: item.id, status: item.fieldValueByName?.name ?? null } : null;
    },

    async setStatus({ projectId, itemId, fieldId, optionId }) {
      await graphql(
        `
          mutation ($project: ID!, $item: ID!, $field: ID!, $option: String!) {
            updateProjectV2ItemFieldValue(
              input: {
                projectId: $project
                itemId: $item
                fieldId: $field
                value: { singleSelectOptionId: $option }
              }
            ) {
              projectV2Item {
                id
              }
            }
          }
        `,
        { project: projectId, item: itemId, field: fieldId, option: optionId },
      );
    },

    async getIssue({ repo, number }) {
      return issueOf(
        JSON.parse(await gh(['api', '--method', 'GET', `repos/${repo}/issues/${number}`])),
      );
    },

    async listOpenIssuesWithLabel({ repo, label }) {
      // One compact JSON object per line keeps a body with line feeds on a single line. The issues endpoint
      // also lists PRs; they carry a pull_request key and are not stories, so they are left out.
      const stdout = await gh([
        'api',
        '--method',
        'GET',
        '--paginate',
        `repos/${repo}/issues`,
        '-f',
        'state=open',
        '-f',
        `labels=${label}`,
        '-F',
        'per_page=100',
        '--jq',
        '.[] | select(has("pull_request") | not) | {number, state, labels: [.labels[].name], body}',
      ]);
      return stdout
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => issueOf(JSON.parse(line)));
    },

    async removeLabel({ repo, number, label }) {
      try {
        await gh([
          'api',
          '--method',
          'DELETE',
          `repos/${repo}/issues/${number}/labels/${encodeURIComponent(label)}`,
        ]);
      } catch (error) {
        // A label that is already gone is the state we wanted, not a failure. Any other error still throws.
        if (error.status !== GONE) throw error;
      }
    },
  };
}

/** True when this file is the entry point, so importing it in a test does not run the CLI. */
function isEntryPoint() {
  return Boolean(process.argv[1]) && pathToFileURL(process.argv[1]).href === import.meta.url;
}

if (isEntryPoint()) {
  const mode = process.argv[2];
  try {
    process.exitCode = await run({ mode, env: process.env, client: createGhClient() });
  } catch (error) {
    console.error(`board-automation: ${error.message}`);
    process.exitCode = 1;
  }
}
