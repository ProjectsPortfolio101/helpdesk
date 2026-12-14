// INFRA-14b static tests (@unit, @security): the "Checkable rules" of docs/stories/INFRA-14b.md (issue #263)
// that are about files, not behaviour: the shape of .github/workflows/board.yml, the supply-chain and
// injection rules over EVERY workflow, and the wiring of the new tests into `pnpm verify`.
// Why static: this workflow holds the first write credential a workflow has in this repository (a GitHub App
// token for the organisation project), so each way it could leak or be steered by a PR author is a rule here.
// Needs node only: no YAML library, so the reader below follows indentation, as in INFRA-14a.static.test.mjs
// (its helpers are copied, not imported, because that file is a test file and runs its tests on import).
// The checker is itself tested against a good sample and mutations of it, in
// tests/infra/fixtures/INFRA-14b/workflows/good-board.yml, so a checker that can never fail would fail here.
// Run: node --test tests/infra/INFRA-14b.static.test.mjs
//
// How the checker finds the jobs (so job ids and step names are free): a step that runs
// `node scripts/board-automation.mjs <mode>` marks its job as the "pr", "label" or "unblock" job; a step that
// uses actions/create-github-app-token is the token step. "pr" and "label" write to the project board and so
// need the App token minted in their own job; "unblock" removes the `blocked` label with the workflow's own
// GITHUB_TOKEN and must hold no App credential. Reading note: the story calls the label-removing job "the
// label job" in its Checkable rules; here that is the "unblock" job (see the open question in the hand-back).
// Round 1 (14 Dec 2026, security review): the PR job runs on `pull_request_target`, so the base branch's copy of
// the workflow runs and a same-repository PR cannot edit the workflow that reads the App key; the key is a secret
// of the GitHub environment `board` (deployment branches: main only), so every job that mints the token, and
// every job in any workflow that reads the key, declares `environment: board`.
// Round 2 (14 Dec 2026, security review): the PR job checks out `base.sha`, and the PR author chooses the base
// branch, so the `pull_request_target` trigger is filtered to `branches: [main]` and the job also requires
// `base.ref == default_branch` (rule baseBranch); the same filter is what makes INFRA-14a's base.sha allowance safe.
// Rules this file adds that the story does not spell out, each from a sentence of the story: a job holding
// the App token has no write permission of its own (the App writes, GITHUB_TOKEN does not), and every job that
// runs the script has a checkout before it.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const WORKFLOWS = join(ROOT, '.github', 'workflows');
const BOARD_YML = join(WORKFLOWS, 'board.yml');
const GOOD = readFileSync(
  join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14b', 'workflows', 'good-board.yml'),
  'utf8',
);
const boardText = () => {
  assert.ok(existsSync(BOARD_YML), '.github/workflows/board.yml does not exist yet');
  return readFileSync(BOARD_YML, 'utf8');
};

// ---------------------------------------------------------------------------------------------------
// Indentation-based YAML reader (copied from INFRA-14a.static.test.mjs; same shapes, same limits).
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

/** The lines nested under `key:` at the given indentation (the first match), or null when absent. */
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

/** Items of a list written inline ("[a, b]") or as "- item" lines under a key's children. */
function listItems(inline, children) {
  if (inline?.startsWith('[')) {
    return inline
      .slice(1, -1)
      .split(',')
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
      .filter(Boolean);
  }
  return (children ?? [])
    .filter((l) => l.text.startsWith('- '))
    .map((l) =>
      l.text
        .slice(2)
        .trim()
        .replace(/^['"]|['"]$/g, ''),
    );
}

/** A permissions map as { name: level }, from "{ a: read }" inline or from nested "a: read" lines. */
function permissionsOf(lines, indent) {
  const inline = inlineValue(lines, 'permissions', indent);
  const children = childrenOf(lines, 'permissions', indent);
  if (inline === null && children === null) return null;
  if (inline?.startsWith('{')) {
    return Object.fromEntries(
      inline
        .slice(1, -1)
        .split(',')
        .map((pair) => pair.split(':').map((s) => s.trim()))
        .filter(([k]) => k),
    );
  }
  if (inline !== null) return { __scalar: inline }; // "read-all" and "write-all"
  return Object.fromEntries(
    children.map((l) => {
      const [k, ...v] = l.text.split(':');
      return [k.trim(), v.join(':').trim()];
    }),
  );
}

/** The job ids under `jobs:` mapped to their lines (children, indentation 4 and deeper). */
function jobsOf(lines) {
  const jobLines = childrenOf(lines, 'jobs') ?? [];
  const jobs = {};
  let current = null;
  for (const l of jobLines) {
    if (l.indent === 2 && l.text.endsWith(':')) {
      current = l.text.slice(0, -1);
      jobs[current] = [];
    } else if (current) jobs[current].push(l);
  }
  return jobs;
}

/** The steps of one job as arrays of lines; the "- " is stripped so a step's keys all sit at indentation 8. */
function stepsOf(jobLines) {
  const steps = [];
  for (const l of childrenOf(jobLines, 'steps', 4) ?? []) {
    if (l.indent === 6 && l.text.startsWith('- ')) {
      steps.push([{ ...l, indent: 8, text: l.text.slice(2).trim() }]);
    } else steps.at(-1)?.push(l);
  }
  return steps;
}

/** The text of a step's `run:` value, comments left out, or null. */
function stepRun(step) {
  const i = step.findIndex((l) => l.indent === 8 && l.text.startsWith('run:'));
  if (i === -1) return null;
  const inline = step[i].text.slice('run:'.length).trim();
  const out = /^[|>][+-]?$/.test(inline) ? [] : [inline];
  for (let j = i + 1; j < step.length && step[j].indent > 8; j++) out.push(step[j].text);
  return out.join('\n');
}

/** A step's `with:` value for one key, without quotes, or null. */
function stepWith(step, key) {
  const value = inlineValue(childrenOf(step, 'with', 8) ?? [], key, 10);
  return value === null ? null : value.replace(/^['"]|['"]$/g, '');
}

/** All text of a step, for "does this step mention X" checks. */
const stepText = (step) => step.map((l) => l.text).join('\n');

/**
 * The text of every `run:` and `script:` value with its line number. Reads RAW lines, comments included:
 * GitHub expands `${{ }}` before the shell sees the text, so a commented expression still injects.
 */
function scriptBodies(text) {
  const raw = text.split('\n').map((line, index) => ({
    text: line.replace(/\r$/, ''),
    number: index + 1,
  }));
  const bodies = [];
  raw.forEach((line, i) => {
    const m = line.text.match(/^(\s*)(- )?(run|script):\s*(.*)$/);
    if (!m) return;
    const keyIndent = m[1].length + (m[2] ? 2 : 0);
    let body = m[4];
    for (let j = i + 1; j < raw.length; j++) {
      const next = raw[j].text;
      const indent = next.length - next.trimStart().length;
      if (next.trim() !== '' && indent <= keyIndent) break;
      body += `\n${next}`;
    }
    bodies.push({ key: m[3], text: body, number: line.number });
  });
  return bodies;
}

/**
 * The only event-payload values a run: or script: block may interpolate: numbers GitHub itself assigns.
 * Everything else under `github.event` can hold text an outsider controls, so it goes through `env:`.
 * The same allowlist as INFRA-14a, on purpose: that test runs over this file too.
 */
const ALLOWED_EVENT_EXPRESSIONS = new Set([
  'github.event.pull_request.number',
  'github.event.number',
]);

/** The reasons each `${{ }}` expression in one run or script text is refused, or [] when all are fine. */
function refusedExpressions(scriptText) {
  const refused = [];
  for (const [whole, inner] of scriptText.matchAll(/\$\{\{([\s\S]*?)\}\}/g)) {
    const reasons = [];
    for (const m of inner.matchAll(/\bgithub\.event\b((?:\.[\w-]+|\[[^\]]*\])*)/gi)) {
      if (!ALLOWED_EVENT_EXPRESSIONS.has(m[0].toLowerCase())) reasons.push(m[0]);
    }
    if (/\bgithub\.head_ref\b/i.test(inner)) reasons.push('github.head_ref');
    if (/\bgithub\s*\[/i.test(inner)) reasons.push('github[...]');
    if (reasons.length) refused.push(`${whole.replace(/\s+/g, ' ')} (${reasons.join(', ')})`);
  }
  return refused;
}

// ---------------------------------------------------------------------------------------------------
// The rules. Each takes the text of one workflow and returns the problems found; [] means it conforms.
// ---------------------------------------------------------------------------------------------------

/** Rule: every `uses:` is a full 40-character SHA with a version comment; a top-level permissions block exists. */
function supplyChainProblems(text) {
  const lines = readLines(text);
  const problems = [];
  for (const l of lines) {
    const m = l.text.match(/^(?:- )?uses:\s*(\S+)(.*)$/);
    if (!m) continue;
    const [, ref, rest] = m;
    if (ref.startsWith('./')) continue;
    if (!/@[0-9a-f]{40}$/.test(ref))
      problems.push(`line ${l.number}: "${ref}" is not pinned to a 40-character commit SHA`);
    else if (!/^\s*#\s*v?\d/.test(rest))
      problems.push(`line ${l.number}: "${ref}" has no version comment`);
  }
  if (permissionsOf(lines, 0) === null) problems.push('no top-level permissions: block');
  return problems;
}

/** Rule: no PR or issue text (or any github.event value but the PR number) is interpolated in run: or script:. */
function injectionProblems(text) {
  return scriptBodies(text).flatMap((b) =>
    refusedExpressions(b.text).map(
      (expression) =>
        `line ${b.number}: ${b.key}: block interpolates untrusted context ${expression}; pass it through env:`,
    ),
  );
}

/** Any spelling of "the PR's own code": its head ref or SHA, its repository, a refs/pull ref, the merge commit. */
const PR_HEAD = /pull_request\.head\b|\bhead_ref\b|refs\/pull\/|merge_commit_sha/;
/** A run: command that fetches PR code or installs packages (an install executes package scripts). */
const PR_CODE_COMMAND =
  /\bgh\s+pr\s+checkout\b|\bgit\s+(?:fetch|checkout|switch|pull|merge|cherry-pick)\b|\b(?:npm|pnpm|yarn|bun)\s+(?:ci|install|i|add)\b|\b(?:npx|pnpx|corepack)\b/;

/**
 * Rule: in a workflow that uses pull_request_target (which runs with secrets), no step checks out, installs or
 * runs anything from the PR head. A checkout may name the base SHA (data the base branch already holds) but not
 * the head ref, head repository, a refs/pull ref or the merge commit; a run: step may not fetch PR code, switch
 * branches or install packages, and may not name the PR head.
 */
function targetCheckoutProblems(text) {
  if (!/\bpull_request_target\b/.test(text)) return [];
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    for (const step of stepsOf(jobLines)) {
      const where = `job ${id} line ${step[0].number}`;
      if ((inlineValue(step, 'uses', 8) ?? '').startsWith('actions/checkout@')) {
        const named = ['ref', 'repository']
          .map((key) => stepWith(step, key) ?? '')
          .filter((value) => PR_HEAD.test(value));
        if (named.length)
          problems.push(
            `${where}: pull_request_target with a checkout of the PR head: ${named.join(', ')}`,
          );
      }
      const run = stepRun(step) ?? '';
      if (PR_CODE_COMMAND.test(run) || PR_HEAD.test(run)) {
        problems.push(
          `${where}: pull_request_target with a run: step that fetches, installs or runs PR code`,
        );
      }
    }
  }
  return problems;
}

/**
 * Rule: the triggers are exactly the two events of the story, each with exactly its types. The PR event is
 * `pull_request_target` (the base branch's copy of the workflow runs); plain `pull_request` is refused because
 * it runs the PR's own copy of the workflow, which could read the App key.
 */
function triggerProblems(text) {
  const on = childrenOf(readLines(text), 'on') ?? [];
  const problems = [];
  const events = on.filter((l) => l.indent === 2).map((l) => l.text.replace(/:.*$/, ''));
  if ([...events].sort((a, b) => a.localeCompare(b)).join() !== 'issues,pull_request_target') {
    problems.push(
      `on: must hold exactly the events issues and pull_request_target, got [${events.join()}]`,
    );
  }
  const expected = {
    pull_request_target: ['converted_to_draft', 'opened', 'ready_for_review', 'reopened'],
    issues: ['closed', 'labeled'],
  };
  for (const [event, want] of Object.entries(expected)) {
    const children = childrenOf(on, event, 2) ?? [];
    const types = listItems(inlineValue(children, 'types', 4), childrenOf(children, 'types', 4));
    if ([...types].sort((a, b) => a.localeCompare(b)).join() !== want.join()) {
      problems.push(
        `${event} types must be exactly [${want.join()}], got [${[...types].sort((a, b) => a.localeCompare(b)).join()}]`,
      );
    }
  }
  return problems;
}

/** Rule: the workflow-level default is `contents: read` and nothing else. */
function defaultPermissionProblems(text) {
  const top = permissionsOf(readLines(text), 0);
  return JSON.stringify(top) === JSON.stringify({ contents: 'read' })
    ? []
    : [`top-level permissions must be exactly { contents: read }, got ${JSON.stringify(top)}`];
}

const MODE = /node\s+scripts\/board-automation\.mjs\s+(pr|label|unblock)\b/;
/** The mode a step runs the script in ("pr", "label", "unblock"), or null. */
const stepMode = (step) => stepRun(step)?.match(MODE)?.[1] ?? null;
/** The mode of a job: the mode of the first step that runs the script, or null. */
const jobMode = (jobLines) =>
  stepsOf(jobLines)
    .map(stepMode)
    .find((m) => m) ?? null;
const isMintStep = (step) =>
  (inlineValue(step, 'uses', 8) ?? '').startsWith('actions/create-github-app-token@');
const SAME_REPO = [
  /github\.event\.pull_request\.head\.repo\.full_name\s*==\s*github\.repository\b/,
  /github\.event\.pull_request\.head\.repo\.full_name\s*==\s*github\.event\.pull_request\.base\.repo\.full_name/,
  /github\.event\.pull_request\.head\.repo\.id\s*==\s*github\.event\.pull_request\.base\.repo\.id/,
];

/** The job's `environment:` name (inline, `{ name: x }` or a nested `name:`), or null when it declares none. */
function environmentOf(jobLines) {
  const unquote = (v) => v.replace(/\s+#.*$/, '').replace(/^['"]|['"]$/g, '');
  const inline = inlineValue(jobLines, 'environment', 4);
  if (inline !== null) {
    const named = inline.match(/^\{\s*name:\s*([^,}]+?)\s*[,}]/);
    return unquote(named ? named[1] : inline);
  }
  const name = (childrenOf(jobLines, 'environment', 4) ?? []).find(
    (l) => l.indent === 6 && l.text.startsWith('name:'),
  );
  return name ? unquote(name.text.slice('name:'.length).trim()) : null;
}

/** Rule: every job that mints the App token declares `environment: board`. */
function environmentProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    if (!stepsOf(jobLines).some(isMintStep)) continue;
    const environment = environmentOf(jobLines);
    if (environment !== 'board') {
      problems.push(
        `job ${id} mints the App token, so it must declare environment: board, got ${JSON.stringify(environment)}`,
      );
    }
  }
  return problems;
}

/** Any way a job can read the App private key: by name, through the whole secrets object, or by inheriting all. */
const KEY_READ =
  /secrets\.BOARD_APP_PRIVATE_KEY|secrets\s*\[|\btoJSON\(\s*secrets\s*\)|^secrets:\s*inherit\b/m;

/**
 * Rule (run over EVERY workflow file): the App private key is read only in a job that declares
 * `environment: board`, and never at workflow level. Without it a PR that edits its own workflow file
 * could read a repository secret; an environment limited to main cannot be reached from a PR branch.
 */
function secretEnvironmentProblems(text) {
  const lines = readLines(text);
  const problems = [];
  const jobs = jobsOf(lines);
  const inJob = new Set(Object.values(jobs).flatMap((jobLines) => jobLines.map((l) => l.number)));
  for (const l of lines) {
    if (!inJob.has(l.number) && KEY_READ.test(l.text)) {
      problems.push(
        `line ${l.number}: the App private key is read outside any job (workflow level)`,
      );
    }
  }
  for (const [id, jobLines] of Object.entries(jobs)) {
    if (!KEY_READ.test(jobLines.map((l) => l.text).join('\n'))) continue;
    if (environmentOf(jobLines) !== 'board') {
      problems.push(`job ${id} reads the App private key without environment: board`);
    }
  }
  return problems;
}

/**
 * Rule: a job that runs on a pull request (the "pr" job, or any job whose `if:` names pull_request_target)
 * runs only when the head repository equals the base repository, so a fork PR gets no App token.
 */
function sameRepoGuardProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    const guard = inlineValue(jobLines, 'if', 4) ?? '';
    if (jobMode(jobLines) !== 'pr' && !/pull_request_target/.test(guard)) continue;
    if (!SAME_REPO.some((re) => re.test(guard))) {
      problems.push(
        `job ${id} must run only when the head repository equals the base repository (if: github.event.pull_request.head.repo.full_name == github.repository)`,
      );
    }
  }
  return problems;
}

/** The PR job's base branch must be the default branch: either operand order, exactly this expression. */
const BASE_IS_DEFAULT = [
  /(?<![\w.])github\.event\.pull_request\.base\.ref\s*==\s*github\.event\.repository\.default_branch(?![\w.])/,
  /(?<![\w.])github\.event\.repository\.default_branch\s*==\s*github\.event\.pull_request\.base\.ref(?![\w.])/,
];

/**
 * Rule (round 2, 14 Dec 2026): the PR job checks out `base.sha`, which is code already on `main` only if the
 * run's base branch is `main`; the PR author chooses the base branch, and a PR into a branch whose
 * scripts/board-automation.mjs was changed would otherwise run that script with the App token. So (1) the
 * `pull_request_target` trigger carries `branches: [main]` and nothing else (no list of other branches, no
 * wildcard, no `branches-ignore`), and (2) every job that runs on a pull request also requires
 * `github.event.pull_request.base.ref == github.event.repository.default_branch` in a chain of `&&` conditions.
 */
function baseBranchProblems(text) {
  const lines = readLines(text);
  const problems = [];
  const target = childrenOf(childrenOf(lines, 'on') ?? [], 'pull_request_target', 2);
  if (target !== null) {
    const branches = listItems(
      inlineValue(target, 'branches', 4),
      childrenOf(target, 'branches', 4),
    );
    if (branches.join() !== 'main') {
      problems.push(
        `on.pull_request_target must be filtered to branches: [main] and nothing else, got [${branches.join()}]`,
      );
    }
  }
  for (const [id, jobLines] of Object.entries(jobsOf(lines))) {
    const guard = inlineValue(jobLines, 'if', 4) ?? '';
    if (jobMode(jobLines) !== 'pr' && !/pull_request_target/.test(guard)) continue;
    if (!BASE_IS_DEFAULT.some((re) => re.test(guard))) {
      problems.push(
        `job ${id} must run only when the PR's base branch is the default branch (if: ... && github.event.pull_request.base.ref == github.event.repository.default_branch)`,
      );
    }
    if (/\|\|/.test(guard)) {
      problems.push(
        `job ${id}: the if: must be a chain of && conditions, an || would let it run for another base branch`,
      );
    }
  }
  return problems;
}

/** Rule: the unblock job runs only for a closed issue that carries the `story` label. */
function unblockStoryProblems(text) {
  const jobs = Object.entries(jobsOf(readLines(text))).filter(
    ([, jobLines]) => jobMode(jobLines) === 'unblock',
  );
  if (!jobs.length) return ['no job runs "node scripts/board-automation.mjs unblock"'];
  const problems = [];
  for (const [id, jobLines] of jobs) {
    const guard = inlineValue(jobLines, 'if', 4) ?? '';
    const story =
      /(?<!!\s*)\bcontains\(\s*github\.event\.issue\.labels\.\*\.name\s*,\s*'story'\s*\)(?!\s*==\s*false)/;
    if (!story.test(guard)) {
      problems.push(
        `job ${id} must run only for an issue that carries the story label (if: ... && contains(github.event.issue.labels.*.name, 'story'))`,
      );
    }
    if (/\|\|/.test(guard)) {
      problems.push(
        `job ${id}: the if: must be a chain of && conditions, an || would let it run without the story label`,
      );
    }
    if (!/github\.event\.action\s*==\s*'closed'/.test(guard)) {
      problems.push(`job ${id} must run only for a closed issue (github.event.action == 'closed')`);
    }
  }
  return problems;
}

/**
 * Rules for the jobs that write to the board ("pr" and "label"): the App token is minted inside each of them
 * from the repository variable and secret; the "pr" job runs only when the head repository equals the base
 * repository; no job that holds the App token has a write permission; the App key and client ID appear
 * nowhere but in a token step; no secret but those two and GITHUB_TOKEN is read.
 */
function boardJobProblems(text) {
  const lines = readLines(text);
  const problems = [];
  const mintLineNumbers = new Set();
  for (const [id, jobLines] of Object.entries(jobsOf(lines))) {
    const steps = stepsOf(jobLines);
    const mints = steps.filter(isMintStep);
    const mode = jobMode(jobLines);
    mints.forEach((st) => st.forEach((l) => mintLineNumbers.add(l.number)));
    if ((mode === 'pr' || mode === 'label') && mints.length === 0) {
      problems.push(
        `job ${id} writes to the board (mode ${mode}) but does not mint the App token in the job`,
      );
    }
    if (mints.length && mode !== 'pr' && mode !== 'label') {
      problems.push(`job ${id} mints the App token but runs no board mode that needs it`);
    }
    for (const st of mints) {
      const t = stepText(st);
      if (!/vars\.BOARD_APP_CLIENT_ID/.test(t))
        problems.push(`job ${id}: the token step must read vars.BOARD_APP_CLIENT_ID`);
      if (!/secrets\.BOARD_APP_PRIVATE_KEY/.test(t))
        problems.push(`job ${id}: the token step must read secrets.BOARD_APP_PRIVATE_KEY`);
    }
    if (mints.length) {
      const perms = permissionsOf(jobLines, 4) ?? permissionsOf(lines, 0) ?? {};
      if (/write/.test(JSON.stringify(perms))) {
        problems.push(
          `job ${id} holds the App token and also has a write permission (${JSON.stringify(perms)}); the App writes the board, GITHUB_TOKEN must not write`,
        );
      }
    }
  }
  problems.push(...sameRepoGuardProblems(text));
  for (const l of lines) {
    if (/BOARD_APP_/.test(l.text) && !mintLineNumbers.has(l.number)) {
      problems.push(`line ${l.number}: BOARD_APP_* is used outside an App-token step`);
    }
  }
  for (const m of text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)) {
    if (!['GITHUB_TOKEN', 'BOARD_APP_PRIVATE_KEY'].includes(m[1]))
      problems.push(
        `reads secrets.${m[1]}; only GITHUB_TOKEN and BOARD_APP_PRIVATE_KEY are allowed`,
      );
  }
  return problems;
}

/**
 * Rule: the job that removes the `blocked` label has `issues: write` and nothing else beyond `contents: read`,
 * holds no App credential, and calls the script with the workflow's own token.
 */
function unblockJobProblems(text) {
  const jobs = Object.entries(jobsOf(readLines(text))).filter(
    ([, jobLines]) => jobMode(jobLines) === 'unblock',
  );
  if (!jobs.length) return ['no job runs "node scripts/board-automation.mjs unblock"'];
  const problems = [];
  for (const [id, jobLines] of jobs) {
    const perms = permissionsOf(jobLines, 4);
    const ok =
      perms !== null &&
      perms.issues === 'write' &&
      Object.keys(perms).every((k) => k === 'issues' || (k === 'contents' && perms[k] === 'read'));
    if (!ok) {
      problems.push(
        `job ${id} must declare permissions issues: write and at most contents: read, got ${JSON.stringify(perms)}`,
      );
    }
    const steps = stepsOf(jobLines);
    if (steps.some(isMintStep) || /BOARD_APP_/.test(stepText(jobLines))) {
      problems.push(`job ${id} must not hold the board App credential`);
    }
    const runStep = steps.find((st) => stepMode(st) === 'unblock');
    const env = childrenOf(runStep, 'env', 8) ?? [];
    if (
      !env.some((l) =>
        /^GH_TOKEN:\s*\$\{\{\s*(secrets\.GITHUB_TOKEN|github\.token)\s*\}\}/.test(l.text),
      )
    ) {
      problems.push(`job ${id}: the script step must get GH_TOKEN from secrets.GITHUB_TOKEN`);
    }
  }
  return problems;
}

/**
 * Rule: the script that runs is the base commit's copy. Each job that runs the script checks out first, with
 * persist-credentials: false; the "pr" job checks out the base SHA, and no job checks out the PR head.
 */
function checkoutProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    const mode = jobMode(jobLines);
    if (!mode) continue;
    const checkouts = stepsOf(jobLines).filter((st) =>
      (inlineValue(st, 'uses', 8) ?? '').startsWith('actions/checkout@'),
    );
    if (!checkouts.length) problems.push(`job ${id} runs the script without a checkout step`);
    for (const st of checkouts) {
      if (stepWith(st, 'persist-credentials') !== 'false')
        problems.push(`job ${id}: checkout must set persist-credentials: false`);
      const ref = stepWith(st, 'ref') ?? '';
      if (mode === 'pr' && !/^\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}$/.test(ref)) {
        problems.push(
          `job ${id}: the pr job must check out with ref: \${{ github.event.pull_request.base.sha }}, got "${ref}"`,
        );
      }
      if (/pull_request|head_ref|refs\/pull/.test(ref.replace(/pull_request\.base\.sha/, ''))) {
        problems.push(`job ${id}: checkout of the PR head: "${ref}"`);
      }
    }
  }
  return problems;
}

/** Any spelling under which a step could hold a token: the App token output or the per-run token. */
const TOKEN =
  /steps\.[\w-]+\.outputs\.token|secrets\.GITHUB_TOKEN|github\.token|GH_TOKEN|GITHUB_TOKEN/;

/**
 * Rule: a token (App token or GITHUB_TOKEN) is passed through `env:` of a step that runs the script, and
 * nowhere else: not at workflow or job level, not in `with:` of a checkout, mint or install step, not in `run:`.
 */
function tokenProblems(text) {
  const lines = readLines(text);
  const problems = [];
  if (TOKEN.test((childrenOf(lines, 'env') ?? []).map((l) => l.text).join('\n')))
    problems.push('a token is set in the workflow-level env:, so every step sees it');
  for (const [id, jobLines] of Object.entries(jobsOf(lines))) {
    if (TOKEN.test((childrenOf(jobLines, 'env', 4) ?? []).map((l) => l.text).join('\n')))
      problems.push(`job ${id} sets a token in the job-level env:, so every step sees it`);
    for (const step of stepsOf(jobLines)) {
      const env = childrenOf(step, 'env', 8) ?? [];
      const rest = step.filter((l) => !env.includes(l));
      if (rest.some((l) => TOKEN.test(l.text))) {
        problems.push(`job ${id} line ${step[0].number}: a token is used outside env:`);
      }
      if (env.some((l) => TOKEN.test(l.text)) && stepMode(step) === null) {
        problems.push(
          `job ${id} line ${step[0].number}: a token is in the env: of a step that does not run the script`,
        );
      }
    }
  }
  return problems;
}

const FILE_TEST =
  /(\[\[?|test)\s+!?\s*-[fes]\s+\S*scripts\/board-automation\.mjs|hashFiles\(\s*['"]scripts\/board-automation\.mjs['"]\s*\)/;

/**
 * Rule: when the base checkout has no scripts/board-automation.mjs (the story's own PR), the job writes a
 * `::notice::` and ends green. So each job that runs the script has a step that tests for the file and
 * writes the notice without failing, and the token step and the script step wait for that test (an `if:`
 * on a step output or on hashFiles), so they are skipped instead of failing on a missing file.
 */
function noticeProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    if (!jobMode(jobLines)) continue;
    const steps = stepsOf(jobLines);
    for (const st of steps.filter((s) => stepMode(s) || isMintStep(s))) {
      if (!/steps\.[\w-]+\.outputs\.|hashFiles\(/.test(inlineValue(st, 'if', 8) ?? '')) {
        problems.push(
          `job ${id} line ${st[0].number}: this step must have an if: on the file test, or it fails when the script is missing`,
        );
      }
    }
    const notice = steps.find(
      (st) => !stepMode(st) && /::notice::/.test(stepRun(st) ?? '') && FILE_TEST.test(stepText(st)),
    );
    if (!notice) {
      problems.push(
        `job ${id} has no step that tests for scripts/board-automation.mjs and writes a ::notice:: when it is missing`,
      );
    } else if (
      /\bexit\s+[1-9]|::error::|continue-on-error/.test(stepText(notice)) ||
      /\bexit\s+[1-9]/.test(stepRun(notice) ?? '')
    ) {
      problems.push(`job ${id}: the missing-script notice step must end successfully`);
    }
  }
  return problems;
}

/** Rule: every `run:` step starts with `set -euo pipefail`. */
function pipefailProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    for (const step of stepsOf(jobLines)) {
      const run = stepRun(step);
      if (run === null) continue;
      if (!/^set\s+-euo\s+pipefail\b/.test(run.trimStart().split('\n')[0])) {
        problems.push(
          `job ${id} line ${step[0].number}: the run: step does not start with set -euo pipefail`,
        );
      }
    }
  }
  return problems;
}

/**
 * Rule: a concurrency group per issue or PR number with cancel-in-progress: true, at workflow level or in
 * every job; across them the group names both `github.event.pull_request.number` and `github.event.issue.number`.
 */
function concurrencyProblems(text) {
  const lines = readLines(text);
  const jobs = jobsOf(lines);
  /** @type {[string, { text: string }[]][]} */
  const defs = [];
  const top = childrenOf(lines, 'concurrency');
  if (top) defs.push(['workflow', top]);
  else {
    for (const [id, jobLines] of Object.entries(jobs)) {
      const c = childrenOf(jobLines, 'concurrency', 4);
      if (c) defs.push([`job ${id}`, c]);
      else return [`no workflow-level concurrency: and job ${id} has none either`];
    }
  }
  if (!defs.length) return ['no concurrency: group'];
  const problems = [];
  let groups = '';
  for (const [where, c] of defs) {
    const group = c.find((l) => l.text.startsWith('group:'))?.text ?? '';
    const cancel = c.find((l) => l.text.startsWith('cancel-in-progress:'))?.text ?? '';
    groups += `${group}\n`;
    if (!/github\.event\.(pull_request|issue)\.number/.test(group))
      problems.push(`${where}: concurrency.group must include the PR or issue number`);
    if (!/^cancel-in-progress:\s*true\s*$/.test(cancel))
      problems.push(`${where}: concurrency.cancel-in-progress must be true`);
  }
  for (const n of ['pull_request', 'issue']) {
    if (!groups.includes(`github.event.${n}.number`))
      problems.push(`no concurrency group uses github.event.${n}.number`);
  }
  return problems;
}

/** One problem list per Checkable rule, so a test (and its mutants) can point at the rule it proves. */
const RULES = {
  triggers: triggerProblems,
  supplyChain: supplyChainProblems,
  defaultPermissions: defaultPermissionProblems,
  boardJobs: boardJobProblems,
  sameRepoGuard: sameRepoGuardProblems,
  baseBranch: baseBranchProblems,
  environment: environmentProblems,
  secretEnvironment: secretEnvironmentProblems,
  unblockJob: unblockJobProblems,
  unblockStory: unblockStoryProblems,
  injection: injectionProblems,
  targetCheckout: targetCheckoutProblems,
  checkout: checkoutProblems,
  token: tokenProblems,
  notice: noticeProblems,
  pipefail: pipefailProblems,
  concurrency: concurrencyProblems,
};
const allProblems = (text) => Object.values(RULES).flatMap((rule) => rule(text));

const workflowFiles = () =>
  readdirSync(WORKFLOWS)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort();

describe('@INFRA-14b The workflow checker accepts a good sample and reports each mutation of it (@unit)', () => {
  test('@INFRA-14b the good sample has no problems under any rule', () => {
    assert.deepEqual(allProblems(GOOD), []);
  });

  /**
   * Each mutation breaks one rule in the good sample. `before` must occur in the sample (so the mutation is
   * real), is replaced by `after`, and the named rule must then report a problem that matches `expect`.
   */
  const mutations = [
    [
      'triggers',
      'a PR type is added',
      'ready_for_review]',
      'ready_for_review, synchronize]',
      /pull_request_target types/,
    ],
    [
      'triggers',
      'a PR type is removed',
      'reopened, converted_to_draft, ready_for_review',
      'reopened, ready_for_review',
      /pull_request_target types/,
    ],
    [
      'triggers',
      'an issues type is added',
      'types: [labeled, closed]',
      'types: [labeled, closed, edited]',
      /issues types/,
    ],
    [
      'triggers',
      'a third event is added',
      '  issues:\n    types: [labeled, closed]\n',
      '  issues:\n    types: [labeled, closed]\n  workflow_dispatch:\n',
      /exactly the events/,
    ],
    [
      'triggers',
      'the PR event is plain pull_request, which runs the PR copy of the workflow',
      '  pull_request_target:\n    types',
      '  pull_request:\n    types',
      /exactly the events issues and pull_request_target/,
    ],
    [
      'triggers',
      'pull_request is added next to pull_request_target',
      '  issues:\n    types: [labeled, closed]\n',
      '  pull_request:\n    types: [opened]\n  issues:\n    types: [labeled, closed]\n',
      /exactly the events/,
    ],
    [
      'environment',
      'the pr job declares no environment',
      "    environment: board\n    timeout-minutes: 5\n    if: github.event_name == 'pull_request_target'",
      "    timeout-minutes: 5\n    if: github.event_name == 'pull_request_target'",
      /job pr-card mints the App token, so it must declare environment: board, got null/,
    ],
    [
      'environment',
      'the label job declares no environment',
      "    environment: board\n    timeout-minutes: 5\n    if: github.event_name == 'issues' && github.event.action == 'labeled'",
      "    timeout-minutes: 5\n    if: github.event_name == 'issues' && github.event.action == 'labeled'",
      /job label-card mints the App token, so it must declare environment: board/,
    ],
    [
      'environment',
      'the pr job names another environment',
      'runs-on: ubuntu-latest\n    environment: board',
      'runs-on: ubuntu-latest\n    environment: production',
      /must declare environment: board, got "production"/,
    ],
    [
      'environment',
      'the environment name is an expression',
      'runs-on: ubuntu-latest\n    environment: board',
      'runs-on: ubuntu-latest\n    environment: ${{ github.base_ref }}',
      /must declare environment: board/,
    ],
    [
      'secretEnvironment',
      'the unblock job reads the App key without an environment',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          APP_KEY: ${{ secrets.BOARD_APP_PRIVATE_KEY }}',
      /job unblock reads the App private key without environment: board/,
    ],
    [
      'secretEnvironment',
      'a new job reads the App key without an environment',
      'node scripts/board-automation.mjs unblock\n',
      'node scripts/board-automation.mjs unblock\n\n  extra:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo "${{ secrets.BOARD_APP_PRIVATE_KEY }}"\n',
      /job extra reads the App private key without environment: board/,
    ],
    [
      'secretEnvironment',
      'the App key is read at workflow level',
      'concurrency:',
      'env:\n  KEY: ${{ secrets.BOARD_APP_PRIVATE_KEY }}\n\nconcurrency:',
      /outside any job/,
    ],
    [
      'secretEnvironment',
      'a job takes the whole secrets object',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          ALL: ${{ toJSON(secrets) }}',
      /job unblock reads the App private key without environment: board/,
    ],
    [
      'secretEnvironment',
      'a job reads the key by a computed secret name',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      "GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          K: ${{ secrets[format('BOARD_APP_{0}', 'PRIVATE_KEY')] }}",
      /job unblock reads the App private key without environment: board/,
    ],
    [
      'sameRepoGuard',
      'the pull_request_target job loses its same-repository guard',
      ' && github.event.pull_request.head.repo.full_name == github.repository\n    permissions',
      '\n    permissions',
      /head repository equals the base repository/,
    ],
    [
      'sameRepoGuard',
      'a second pull_request_target job has no guard',
      'node scripts/board-automation.mjs unblock\n',
      "node scripts/board-automation.mjs unblock\n\n  extra:\n    runs-on: ubuntu-latest\n    if: github.event_name == 'pull_request_target'\n    steps:\n      - run: echo hi\n",
      /job extra must run only when the head repository equals/,
    ],
    [
      'baseBranch',
      'the branches filter is missing',
      '    branches: [main]\n',
      '',
      /filtered to branches: \[main\] and nothing else, got \[\]/,
    ],
    [
      'baseBranch',
      'the filter lists another branch next to main',
      'branches: [main]',
      'branches: [main, release]',
      /got \[main,release\]/,
    ],
    [
      'baseBranch',
      'the filter lists only another branch',
      'branches: [main]',
      'branches: [develop]',
      /got \[develop\]/,
    ],
    [
      'baseBranch',
      'the filter is a double-star wildcard',
      'branches: [main]',
      "branches: ['**']",
      /got \[\*\*\]/,
    ],
    [
      'baseBranch',
      'the filter is a single-star wildcard next to main',
      'branches: [main]',
      "branches: [main, '*']",
      /got \[main,\*\]/,
    ],
    [
      'baseBranch',
      'the filter is a prefix wildcard',
      'branches: [main]',
      "branches: ['main*']",
      /got \[main\*\]/,
    ],
    [
      'baseBranch',
      'the filter is written as a block list with a second branch',
      '    branches: [main]\n',
      '    branches:\n      - main\n      - release/*\n',
      /got \[main,release\/\*\]/,
    ],
    [
      'baseBranch',
      'branches-ignore replaces the branches filter',
      'branches: [main]',
      'branches-ignore: [develop]',
      /filtered to branches: \[main\] and nothing else/,
    ],
    [
      'baseBranch',
      'the base-ref condition is missing from the pr job',
      ' && github.event.pull_request.base.ref == github.event.repository.default_branch',
      '',
      /job pr-card must run only when the PR's base branch is the default branch/,
    ],
    [
      'baseBranch',
      'the condition compares head.ref instead of base.ref',
      'github.event.pull_request.base.ref == github.event.repository.default_branch',
      'github.event.pull_request.head.ref == github.event.repository.default_branch',
      /job pr-card must run only when the PR's base branch is the default branch/,
    ],
    [
      'baseBranch',
      'the condition compares base.ref with a literal other branch',
      'github.event.pull_request.base.ref == github.event.repository.default_branch',
      "github.event.pull_request.base.ref == 'develop'",
      /job pr-card must run only when the PR's base branch is the default branch/,
    ],
    [
      'baseBranch',
      'the condition compares base.ref with a look-alike of default_branch',
      'github.event.repository.default_branch &&',
      'github.event.repository.default_branch_name &&',
      /job pr-card must run only when the PR's base branch is the default branch/,
    ],
    [
      'baseBranch',
      'the condition says != instead of ==',
      'github.event.pull_request.base.ref == github.event.repository.default_branch',
      'github.event.pull_request.base.ref != github.event.repository.default_branch',
      /job pr-card must run only when the PR's base branch is the default branch/,
    ],
    [
      'baseBranch',
      'the condition is joined with ||, so another base branch can still run',
      'default_branch && github.event.pull_request.head',
      'default_branch || github.event.pull_request.head',
      /chain of && conditions/,
    ],
    [
      'baseBranch',
      'a second pull_request_target job has no base-ref condition',
      'node scripts/board-automation.mjs unblock\n',
      "node scripts/board-automation.mjs unblock\n\n  extra:\n    runs-on: ubuntu-latest\n    if: github.event_name == 'pull_request_target'\n    steps:\n      - run: echo hi\n",
      /job extra must run only when the PR's base branch is the default branch/,
    ],
    [
      'targetCheckout',
      'the pr job checks out the PR head SHA',
      'ref: ${{ github.event.pull_request.base.sha }}',
      'ref: ${{ github.event.pull_request.head.sha }}',
      /checkout of the PR head/,
    ],
    [
      'targetCheckout',
      'the pr job checks out refs/pull/N/merge',
      'ref: ${{ github.event.pull_request.base.sha }}',
      'ref: refs/pull/${{ github.event.number }}/merge',
      /checkout of the PR head/,
    ],
    [
      'targetCheckout',
      'the pr job checks out the head repository',
      'ref: ${{ github.event.pull_request.base.sha }}\n',
      'ref: ${{ github.event.pull_request.base.sha }}\n          repository: ${{ github.event.pull_request.head.repo.full_name }}\n',
      /checkout of the PR head/,
    ],
    [
      'targetCheckout',
      'a step runs gh pr checkout',
      'node scripts/board-automation.mjs pr',
      'gh pr checkout "$PR_NUMBER"\n          node scripts/board-automation.mjs pr',
      /fetches, installs or runs PR code/,
    ],
    [
      'targetCheckout',
      'a step fetches a pull ref',
      'node scripts/board-automation.mjs pr',
      'git fetch origin refs/pull/1/head\n          node scripts/board-automation.mjs pr',
      /fetches, installs or runs PR code/,
    ],
    [
      'targetCheckout',
      'a step installs packages',
      'node scripts/board-automation.mjs pr',
      'pnpm install\n          node scripts/board-automation.mjs pr',
      /fetches, installs or runs PR code/,
    ],
    [
      'unblockStory',
      'the unblock job no longer requires the story label',
      " && contains(github.event.issue.labels.*.name, 'story')",
      '',
      /carries the story label/,
    ],
    [
      'unblockStory',
      'the story label condition is negated',
      "&& contains(github.event.issue.labels.*.name, 'story')",
      "&& !contains(github.event.issue.labels.*.name, 'story')",
      /carries the story label/,
    ],
    [
      'unblockStory',
      'the condition names another label',
      "'story')",
      "'bug')",
      /carries the story label/,
    ],
    [
      'unblockStory',
      'the story label is joined with ||',
      "&& contains(github.event.issue.labels.*.name, 'story')",
      "|| contains(github.event.issue.labels.*.name, 'story')",
      /chain of && conditions/,
    ],
    [
      'unblockStory',
      'the unblock job no longer requires a closed issue',
      " && github.event.action == 'closed'",
      '',
      /closed issue/,
    ],
    [
      'supplyChain',
      'an action is pinned to a tag',
      'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
      'actions/checkout@v7',
      /not pinned/,
    ],
    [
      'supplyChain',
      'the version comment is missing',
      'actions/create-github-app-token@1111111111111111111111111111111111111111 # v3.0.0',
      'actions/create-github-app-token@1111111111111111111111111111111111111111',
      /no version comment/,
    ],
    [
      'supplyChain',
      'the top-level permissions are removed',
      'permissions:\n  contents: read\n\nconcurrency',
      'concurrency',
      /no top-level permissions/,
    ],
    [
      'defaultPermissions',
      'the default is write-all',
      'permissions:\n  contents: read\n\nconcurrency',
      'permissions: write-all\n\nconcurrency',
      /exactly \{ contents: read \}/,
    ],
    [
      'defaultPermissions',
      'the default gains a write',
      'permissions:\n  contents: read\n\nconcurrency',
      'permissions:\n  contents: read\n  issues: write\n\nconcurrency',
      /exactly \{ contents: read \}/,
    ],
    [
      'boardJobs',
      'the same-repository guard is dropped',
      ' && github.event.pull_request.head.repo.full_name == github.repository\n    permissions',
      '\n    permissions',
      /head repository equals the base repository/,
    ],
    [
      'boardJobs',
      'the guard compares the wrong thing',
      'head.repo.full_name == github.repository',
      'head.repo.full_name != github.repository',
      /head repository equals the base repository/,
    ],
    [
      'boardJobs',
      'the label job mints no token',
      "uses: actions/create-github-app-token@1111111111111111111111111111111111111111 # v3.0.0\n        if: steps.script.outputs.present == 'true'\n        id: app-token\n        with:\n          client-id: ${{ vars.BOARD_APP_CLIENT_ID }}\n          private-key: ${{ secrets.BOARD_APP_PRIVATE_KEY }}\n      - name: Move the card to Needs Mohsin",
      'name: Skip the token\n        run: echo skipped\n      - name: Move the card to Needs Mohsin',
      /does not mint the App token/,
    ],
    [
      'boardJobs',
      'the token is minted at workflow level',
      'concurrency:',
      'env:\n  KEY: ${{ secrets.BOARD_APP_PRIVATE_KEY }}\n\nconcurrency:',
      /BOARD_APP_\* is used outside/,
    ],
    [
      'boardJobs',
      'the pr job gains a write permission',
      'permissions:\n      contents: read\n    steps:',
      'permissions:\n      contents: read\n      pull-requests: write\n    steps:',
      /holds the App token and also has a write permission/,
    ],
    [
      'boardJobs',
      'another secret is read',
      'PR_NUMBER: ${{ github.event.pull_request.number }}',
      'PR_NUMBER: ${{ github.event.pull_request.number }}\n          DEPLOY: ${{ secrets.DEPLOY_KEY }}',
      /secrets\.DEPLOY_KEY/,
    ],
    [
      'unblockJob',
      'the unblock job loses issues: write',
      '      contents: read\n      issues: write',
      '      contents: read',
      /issues: write/,
    ],
    [
      'unblockJob',
      'the unblock job gains pull-requests: write',
      '      contents: read\n      issues: write',
      '      contents: read\n      issues: write\n      pull-requests: write',
      /at most contents: read/,
    ],
    [
      'unblockJob',
      'the unblock job holds the App key',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n          APP_KEY: ${{ secrets.BOARD_APP_PRIVATE_KEY }}',
      /must not hold the board App credential/,
    ],
    [
      'unblockJob',
      'the unblock job writes with another token',
      'GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}',
      'GH_TOKEN: ${{ secrets.PERSONAL_TOKEN }}',
      /GH_TOKEN from secrets\.GITHUB_TOKEN/,
    ],
    [
      'injection',
      'a PR title is interpolated in run:',
      'node scripts/board-automation.mjs pr',
      'echo "${{ github.event.pull_request.title }}"\n          node scripts/board-automation.mjs pr',
      /pull_request\.title/,
    ],
    [
      'injection',
      'a label name is interpolated in run:',
      'node scripts/board-automation.mjs label',
      'echo "${{ github.event.label.name }}"\n          node scripts/board-automation.mjs label',
      /label\.name/,
    ],
    [
      'injection',
      'an issue body is interpolated in run:',
      'node scripts/board-automation.mjs unblock',
      'echo "${{ github.event.issue.body }}"\n          node scripts/board-automation.mjs unblock',
      /issue\.body/,
    ],
    [
      'injection',
      'the head ref is interpolated in a shell comment',
      'node scripts/board-automation.mjs pr',
      '# ${{ github.head_ref }}\n          node scripts/board-automation.mjs pr',
      /head_ref/,
    ],
    [
      'checkout',
      'persist-credentials is dropped',
      '        with:\n          ref: ${{ github.event.pull_request.base.sha }}\n          persist-credentials: false',
      '        with:\n          ref: ${{ github.event.pull_request.base.sha }}',
      /persist-credentials: false/,
    ],
    [
      'checkout',
      'persist-credentials is true',
      'persist-credentials: false',
      'persist-credentials: true',
      /persist-credentials: false/,
    ],
    [
      'checkout',
      'the pr job checks out the PR head',
      'ref: ${{ github.event.pull_request.base.sha }}',
      'ref: ${{ github.event.pull_request.head.sha }}',
      /base\.sha/,
    ],
    [
      'checkout',
      'the pr job checks out the default branch',
      '          ref: ${{ github.event.pull_request.base.sha }}\n',
      '',
      /base\.sha/,
    ],
    [
      'token',
      'the token is given to the checkout step',
      'persist-credentials: false\n      - name: Find',
      'persist-credentials: false\n          token: ${{ secrets.GITHUB_TOKEN }}\n      - name: Find',
      /token is used outside env/,
    ],
    [
      'token',
      'the token is set at job level',
      "    timeout-minutes: 5\n    if: github.event_name == 'issues' && github.event.action == 'labeled'",
      "    timeout-minutes: 5\n    env:\n      GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n    if: github.event_name == 'issues' && github.event.action == 'labeled'",
      /job-level env/,
    ],
    [
      'token',
      'the token is set at workflow level',
      'concurrency:',
      'env:\n  GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n\nconcurrency:',
      /workflow-level env/,
    ],
    [
      'token',
      'the token is on the step that looks for the script',
      'id: script\n        run:',
      'id: script\n        env:\n          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}\n        run:',
      /does not run the script/,
    ],
    [
      'token',
      'the token is echoed in run:',
      'node scripts/board-automation.mjs pr',
      'echo "$GH_TOKEN"\n          node scripts/board-automation.mjs pr',
      /token is used outside env/,
    ],
    [
      'notice',
      'the notice is removed',
      '            echo "::notice::scripts/board-automation.mjs is not on the base commit yet, so the board automation is skipped"\n',
      '            echo "skipped"\n',
      /no step that tests for scripts\/board-automation\.mjs/,
    ],
    [
      'notice',
      'the notice step fails',
      '            echo "::notice::scripts/board-automation.mjs is not on the base commit yet, so the board automation is skipped"\n',
      '            echo "::notice::scripts/board-automation.mjs is not on the base commit yet"\n            exit 1\n',
      /must end successfully/,
    ],
    [
      'notice',
      'the script step has no if:',
      "      - name: Move the linked card\n        if: steps.script.outputs.present == 'true'\n",
      '      - name: Move the linked card\n',
      /must have an if:/,
    ],
    [
      'notice',
      'the token step has no if:',
      "        if: steps.script.outputs.present == 'true'\n        id: app-token",
      '        id: app-token',
      /must have an if:/,
    ],
    [
      'pipefail',
      'one run: step has no set -euo pipefail',
      'set -euo pipefail\n          node scripts/board-automation.mjs unblock',
      'node scripts/board-automation.mjs unblock',
      /does not start with set -euo pipefail/,
    ],
    [
      'pipefail',
      'set -e only',
      'run: |\n          set -euo pipefail\n          node scripts/board-automation.mjs label',
      'run: |\n          set -e\n          node scripts/board-automation.mjs label',
      /does not start with set -euo pipefail/,
    ],
    [
      'concurrency',
      'cancel-in-progress is false',
      'cancel-in-progress: true',
      'cancel-in-progress: false',
      /cancel-in-progress must be true/,
    ],
    [
      'concurrency',
      'the group has no number',
      'group: board-${{ github.event.pull_request.number || github.event.issue.number }}',
      'group: board',
      /must include the PR or issue number/,
    ],
    [
      'concurrency',
      'the group lacks the issue number',
      'group: board-${{ github.event.pull_request.number || github.event.issue.number }}',
      'group: board-${{ github.event.pull_request.number }}',
      /github\.event\.issue\.number/,
    ],
    [
      'concurrency',
      'there is no concurrency',
      'concurrency:\n  group: board-${{ github.event.pull_request.number || github.event.issue.number }}\n  cancel-in-progress: true\n',
      '',
      /concurrency/,
    ],
  ];
  for (const [rule, what, before, after, expect] of mutations) {
    test(`@INFRA-14b ${rule}: ${what} is reported`, () => {
      assert.ok(
        GOOD.includes(before),
        `the good sample no longer contains the text to mutate: ${before}`,
      );
      const mutated = GOOD.replace(before, after);
      assert.notEqual(mutated, GOOD);
      const problems = RULES[rule](mutated);
      assert.match(
        problems.join('\n'),
        expect,
        `rule "${rule}" missed "${what}"; reported: ${problems}`,
      );
    });
  }

  test('@INFRA-14b pull_request_target with a checkout of the PR head is reported', () => {
    const mutated = GOOD.replace(
      'ref: ${{ github.event.pull_request.base.sha }}',
      'ref: ${{ github.event.pull_request.head.sha }}',
    );
    assert.equal(targetCheckoutProblems(mutated).length, 1);
    // The good sample really uses pull_request_target, so this empty result is not a vacuous one.
    assert.match(GOOD, /\n {2}pull_request_target:\n/);
    assert.deepEqual(targetCheckoutProblems(GOOD), []);
  });

  test('@INFRA-14b an environment written as a nested name: or as { name: board } is accepted', () => {
    const nested = GOOD.replaceAll('environment: board', 'environment:\n      name: board');
    const braces = GOOD.replaceAll('environment: board', 'environment: { name: board }');
    for (const text of [nested, braces]) {
      assert.deepEqual(environmentProblems(text), []);
      assert.deepEqual(secretEnvironmentProblems(text), []);
    }
  });

  test('@INFRA-14b a hashFiles condition is accepted as the file test, as is a negated [ -f ] test', () => {
    const viaHashFiles = GOOD.replace(
      '- name: Find the script on the base commit\n        id: script\n        run: |',
      "- name: Find the script on the base commit\n        id: script\n        if: hashFiles('scripts/board-automation.mjs') == ''\n        run: |",
    );
    assert.deepEqual(noticeProblems(viaHashFiles), []);
    const negated = GOOD.replaceAll(
      'if [ -f scripts/board-automation.mjs ]',
      'if [ ! -f scripts/board-automation.mjs ]',
    );
    assert.deepEqual(noticeProblems(negated), []);
  });
});

describe('@INFRA-14b The board workflow follows the story rules (@unit @security)', () => {
  test('@INFRA-14b .github/workflows/board.yml exists', () => {
    assert.ok(existsSync(BOARD_YML), '.github/workflows/board.yml does not exist yet');
  });

  const checkable = [
    [
      'triggers',
      'Triggers: pull_request_target opened, reopened, converted_to_draft, ready_for_review; issues labeled, closed',
    ],
    ['environment', 'Every job that mints the App token declares environment: board'],
    [
      'secretEnvironment',
      'The App private key is read only in a job that declares environment: board',
    ],
    [
      'sameRepoGuard',
      'The pull_request_target job runs only when the head repository equals the base repository',
    ],
    [
      'targetCheckout',
      'The pull_request_target job never checks out, installs or runs anything from the PR head',
    ],
    [
      'baseBranch',
      'The pull_request_target trigger is filtered to branches: [main] and the PR job requires base.ref == default_branch',
    ],
    ['unblockStory', 'The unblock job runs only for a closed issue that carries the story label'],
    [
      'supplyChain',
      'Every uses: is a full 40-character commit SHA with a version comment; a top-level permissions block exists',
    ],
    ['defaultPermissions', 'The default permissions are contents: read'],
    [
      'boardJobs',
      'The App token is minted in the job that needs it, and the board job runs only when the head repository equals the base repository',
    ],
    [
      'unblockJob',
      'The job that clears the label has issues: write and nothing else beyond contents: read, and no board credential',
    ],
    [
      'checkout',
      'The script is the base commit copy: base SHA checkout with persist-credentials: false',
    ],
    ['token', 'The token is passed through env: only to the steps that call the API'],
    [
      'notice',
      'A base checkout with no scripts/board-automation.mjs writes a notice and ends successfully',
    ],
    ['pipefail', 'Every run: step starts with set -euo pipefail'],
    ['concurrency', 'A concurrency group per issue or PR number with cancel-in-progress: true'],
  ];
  for (const [rule, title] of checkable) {
    test(`@INFRA-14b ${title}`, () => {
      if (rule === 'targetCheckout' || rule === 'sameRepoGuard' || rule === 'baseBranch') {
        // Both rules pass trivially on a workflow with no pull_request_target job; the story needs one.
        assert.match(
          boardText(),
          /^ {2}pull_request_target:/m,
          'board.yml has no pull_request_target trigger, so this rule would prove nothing',
        );
      }
      const problems = RULES[rule](boardText());
      assert.deepEqual(
        problems,
        [],
        `board.yml breaks the "${rule}" rule:\n${problems.join('\n')}`,
      );
    });
  }
});

describe('@INFRA-14b Every workflow in the repository is pinned and injection-safe (@unit @security)', () => {
  test('@INFRA-14b board.yml is among the workflow files checked (guards against checking nothing)', () => {
    assert.ok(workflowFiles().includes('board.yml'), `found ${workflowFiles()}`);
  });

  for (const name of workflowFiles()) {
    const read = () => readFileSync(join(WORKFLOWS, name), 'utf8');
    test(`@INFRA-14b ${name}: no pull_request_target together with a checkout of the PR head`, () => {
      assert.deepEqual(targetCheckoutProblems(read()), []);
    });
    test(`@INFRA-14b ${name}: the App private key is read only in a job with environment: board`, () => {
      assert.deepEqual(secretEnvironmentProblems(read()), []);
    });
    test(`@INFRA-14b ${name}: no PR or issue text interpolated with \${{ }} in a run: or script: block`, () => {
      assert.deepEqual(injectionProblems(read()), []);
    });
    test(`@INFRA-14b ${name}: every uses: is a 40-character SHA with a version comment`, () => {
      assert.deepEqual(supplyChainProblems(read()), []);
    });
  }
});

describe('@INFRA-14b The new tests run inside pnpm verify through test:infra-static (@unit)', () => {
  test('@INFRA-14b the test:infra-static script runs the INFRA-14b test files', () => {
    const script = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).scripts[
      'test:infra-static'
    ];
    for (const file of ['decisions', 'static', 'parity', 'client']) {
      const path = `tests/infra/INFRA-14b.${file}.test.mjs`;
      assert.ok(
        script.includes(path) || script.includes('tests/infra/INFRA-14b.*.test.mjs'),
        `test:infra-static does not run ${path}`,
      );
    }
  });
});
