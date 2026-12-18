// INFRA-14a static tests (@unit, @security): the "Checkable rules" about files rather than behaviour
// (docs/stories/INFRA-14a.md, issue #262): the shape of .github/workflows/pr-policy.yml, the supply-chain
// and injection rules over every workflow, and the wiring of the new tests into `pnpm verify`.
// Needs node only: no YAML library (the repo has none and the story adds no dependency), so the checker
// below reads the indentation of the files. It is itself tested against good and bad samples in
// tests/infra/fixtures/INFRA-14a/workflows/, so a checker that can never fail would fail here.
// Run: node --test tests/infra/INFRA-14a.static.test.mjs
// The interface the workflow calls is written in the header of INFRA-14a.policy.test.mjs.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const WORKFLOWS = join(ROOT, '.github', 'workflows');
const FIXTURE_WORKFLOWS = join(ROOT, 'tests', 'infra', 'fixtures', 'INFRA-14a', 'workflows');
const PR_POLICY_YML = join(WORKFLOWS, 'pr-policy.yml');
const fixture = (name) => readFileSync(join(FIXTURE_WORKFLOWS, name), 'utf8');

// ---------------------------------------------------------------------------------------------------
// A small indentation-based reader. It understands exactly the YAML shapes GitHub workflows use here:
// "key: value", "key:" followed by a deeper block, inline lists "[a, b]" and inline maps "{ a: b }".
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

/**
 * The lines nested under `key:` at the given indentation (the first match), or null when absent.
 * Block-scalar bodies ("run: |") are nested lines too, so callers get their text as well.
 */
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

/**
 * The steps of one job (from `jobsOf`) as arrays of lines. The "- " that opens a step is stripped from its
 * first line, so the step's own keys (`uses`, `with`, `env`, `run`, `if`) all sit at indentation 8.
 */
function stepsOf(jobLines) {
  const steps = [];
  for (const l of childrenOf(jobLines, 'steps', 4) ?? []) {
    if (l.indent === 6 && l.text.startsWith('- ')) {
      steps.push([{ ...l, indent: 8, text: l.text.slice(2).trim() }]);
    } else steps.at(-1)?.push(l);
  }
  return steps;
}

/** The text of a step's `run:` value, comments left out (the lines come from `readLines`), or null. */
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
 * The text of every `run:` and `script:` value (inline or block scalar), with its line number.
 * Reads the RAW lines, comments and blank lines included: GitHub expands `${{ }}` before the shell or
 * the script engine sees the text, so a `# ${{ github.event.pull_request.body }}` shell comment inside a
 * `run: |` block still injects. A block ends at the first non-blank line indented no deeper than its key.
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
    // "- run:" puts the key two columns right of the dash; the block must be deeper than the key.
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
 * Everything else under `github.event` can hold text an outsider controls (titles, comment bodies, branch
 * names, commit messages), so it must go through `env:` instead. An allowlist, so a new payload field or a
 * new event type is refused by default.
 */
const ALLOWED_EVENT_EXPRESSIONS = new Set([
  'github.event.pull_request.number',
  'github.event.number',
]);

/**
 * The reasons each `${{ }}` expression in one run or script text is refused, or [] when all are fine.
 * Refused: any `github.event` reference (dotted or bracketed, any letter case, as a whole object too, which
 * covers `toJSON(github.event)`) except the allowlist, `github.head_ref` (the branch name an outsider
 * picks), and bracket access to `github` itself, which could hide either.
 */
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

/** Every `uses:` line of a workflow with its line number. */
function usesLines(lines) {
  return lines
    .map((l) => ({ ...l, match: l.text.match(/^(?:- )?uses:\s*(\S+)(.*)$/) }))
    .filter((l) => l.match);
}

/** Problems with unpinned actions and missing top-level permissions, for one workflow text. */
function supplyChainProblems(text) {
  const lines = readLines(text);
  const problems = [];
  for (const l of usesLines(lines)) {
    const [, ref, rest] = l.match;
    if (ref.startsWith('./')) continue; // a local action lives in this repository
    if (!/@[0-9a-f]{40}$/.test(ref))
      problems.push(`line ${l.number}: "${ref}" is not pinned to a 40-character commit SHA`);
    else if (!/^\s*#\s*v?\d/.test(rest))
      problems.push(`line ${l.number}: "${ref}" has no version comment`);
  }
  if (permissionsOf(lines, 0) === null) problems.push('no top-level permissions: block');
  return problems;
}

/** Problems with event data inside run or script blocks, for one workflow text. */
function injectionProblems(text) {
  return scriptBodies(text).flatMap((b) =>
    refusedExpressions(b.text).map(
      (expression) =>
        `line ${b.number}: ${b.key}: block interpolates untrusted context ${expression}; only github.event.pull_request.number and github.event.number are allowed, pass anything else through env:`,
    ),
  );
}

/**
 * True when the workflow's `pull_request_target` trigger is filtered to the branch `main` and nothing else
 * (`branches: [main]`). The bare form `on: pull_request_target`, an inline event list, a missing filter, a second
 * branch, a wildcard and `branches-ignore` all give false.
 */
function targetFilteredToMain(lines) {
  const target = childrenOf(childrenOf(lines, 'on') ?? [], 'pull_request_target', 2);
  if (target === null) return false;
  return (
    listItems(inlineValue(target, 'branches', 4), childrenOf(target, 'branches', 4)).join() ===
    'main'
  );
}

/**
 * Problems with pull_request_target plus a checkout of the PR head, for one workflow text. A checkout of
 * `base.sha` is allowed only when the trigger is filtered to `main` only (see targetFilteredToMain): the PR
 * author chooses the base branch, so `base.sha` is code already on `main` only when the trigger admits PRs into
 * `main` and nothing else. With any other trigger a `base.sha` checkout is reported like a head checkout
 * (INFRA-14b round 2, 14 Dec 2026).
 */
function targetCheckoutProblems(text) {
  if (!/\bpull_request_target\b/.test(text)) return [];
  const lines = readLines(text);
  const baseIsSafe = targetFilteredToMain(lines);
  const problems = [];
  lines.forEach((l, i) => {
    if (!/uses:\s*actions\/checkout@/.test(l.text)) return;
    // The step's own lines: from the "uses" line (or its "- " start) to the next step.
    const stepStart = l.text.startsWith('- ') ? l.indent : l.indent - 2;
    let end = i + 1;
    while (end < lines.length && lines[end].indent > stepStart) end++;
    // The one safe form (INFRA-14b): the BASE commit, but only when the trigger is limited to main, because the
    // PR author chooses the base branch (a PR into another branch would put that branch's code here). The whole
    // line must be exactly that expression, so a look-alike such as "base.sha_x" or "head.sha # base.sha" is
    // still refused.
    const SAFE_REF =
      /^\s*(?:-\s+)?ref:\s*\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}\s*$/;
    const unsafe = lines
      .slice(i, end)
      .filter((x) => !(baseIsSafe && SAFE_REF.test(x.text)))
      .map((x) => x.text)
      .join('\n');
    if (
      /ref:\s*.*(pull_request\.head|head_ref|refs\/pull\/|github\.event\.pull_request)/.test(unsafe)
    ) {
      problems.push(`line ${l.number}: pull_request_target with a checkout of the PR head`);
    }
  });
  return problems;
}

/**
 * Problems with a piped command that could fail unnoticed. GitHub runs a plain `run:` with `sh -e`, where a
 * pipeline succeeds when its LAST command does; `shell: bash` adds pipefail. So every step whose run text
 * has a pipe needs `shell: bash`, or a first line `set -euo pipefail` (or `set -o pipefail`). A "|" inside
 * quotes (a jq filter) and "||" are not pipes.
 */
function pipefailProblems(text) {
  const problems = [];
  for (const [id, jobLines] of Object.entries(jobsOf(readLines(text)))) {
    for (const step of stepsOf(jobLines)) {
      const run = stepRun(step);
      if (run === null) continue;
      const unquoted = run
        .replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '')
        .split('||')
        .join('');
      if (!unquoted.includes('|')) continue;
      const shell = (inlineValue(step, 'shell', 8) ?? '').replace(/^['"]|['"]$/g, '');
      const first = run.trimStart().split('\n')[0];
      if (shell === 'bash' || /^set(\s+-[a-z]+)*\s+-[a-z]*o\s+pipefail\b/.test(first)) continue;
      problems.push(
        `job ${id} line ${step[0].number}: a step pipes but has neither "shell: bash" nor a first line "set -euo pipefail", so a failure before the pipe is lost`,
      );
    }
  }
  return problems;
}

/**
 * Problems with the visible notice for fork PRs. The label job is skipped for a fork (its token is
 * read-only), so some step in a job without write permissions must say so: a step conditioned on the head
 * repository differing from this one, whose run text has a `::notice::` line that says the security label
 * is not added automatically for fork PRs. Without it a fork PR passes with no sign that the label was skipped.
 */
function forkNoticeProblems(lines, jobs) {
  const topLevel = permissionsOf(lines, 0);
  for (const jobLines of Object.values(jobs)) {
    if (/write/.test(JSON.stringify(permissionsOf(jobLines, 4) ?? topLevel))) continue;
    for (const step of stepsOf(jobLines)) {
      const condition = inlineValue(step, 'if', 8) ?? '';
      if (
        !/github\.event\.pull_request\.head\.repo\.full_name\s*!=\s*github\.repository/.test(
          condition,
        )
      )
        continue;
      const notice = (stepRun(step) ?? '').split('\n').find((l) => l.includes('::notice::')) ?? '';
      if (
        /security label/i.test(notice) &&
        /not added automatically/i.test(notice) &&
        /fork/i.test(notice)
      )
        return [];
    }
  }
  return [
    'no step in a read-only job writes the fork notice: it needs if: github.event.pull_request.head.repo.full_name != github.repository and a run line with ::notice:: saying the security label is not added automatically for fork PRs',
  ];
}

/** Names under which a step can hold the per-run token. */
const TOKEN_NAME = /GH_TOKEN|GITHUB_TOKEN|github\.token/;

/**
 * Problems with where the GitHub token goes. It may sit only in the step that calls `gh api`, never at
 * workflow or job level (every step would see it) and never on a step that runs the labeller, so code in
 * the labeller cannot use it. Any split of the label job into steps passes when it follows those rules.
 */
function tokenProblems(lines, jobs) {
  const problems = [];
  if (TOKEN_NAME.test((childrenOf(lines, 'env') ?? []).map((l) => l.text).join('\n')))
    problems.push('the token is set in the workflow-level env:, so every step sees it');
  for (const [id, jobLines] of Object.entries(jobs)) {
    if (TOKEN_NAME.test((childrenOf(jobLines, 'env', 4) ?? []).map((l) => l.text).join('\n')))
      problems.push(`job ${id} sets the token in the job-level env:, so every step sees it`);
    for (const step of stepsOf(jobLines)) {
      const text = stepText(step);
      if (!TOKEN_NAME.test(text)) continue;
      if (/scripts\/pr-policy\.mjs/.test(text))
        problems.push(
          `job ${id} line ${step[0].number}: the token is on a step that runs scripts/pr-policy.mjs`,
        );
      else if (!/\bgh\s+api\b/.test(text))
        problems.push(
          `job ${id} line ${step[0].number}: the token is on a step that does not call gh api`,
        );
    }
  }
  const labelSteps = stepsOf(jobs['security-label'] ?? []);
  if (!labelSteps.some((st) => TOKEN_NAME.test(stepText(st)) && /\bgh\s+api\b/.test(stepText(st))))
    problems.push('job security-label has no step that calls gh api with the token');
  return problems;
}

/** Problems with the pr-policy workflow's own shape, for one workflow text. Empty means it conforms. */
function prPolicyProblems(text) {
  const lines = readLines(text);
  const problems = [];

  // Trigger: pull_request only, with the five types, branch main and no path filter.
  const on = childrenOf(lines, 'on') ?? [];
  if (/\bpull_request_target\b/.test(text))
    problems.push('uses pull_request_target; this story uses plain pull_request');
  const prIndent = on.find((l) => l.text.startsWith('pull_request:'))?.indent;
  if (prIndent === undefined) problems.push('on: has no pull_request trigger');
  else {
    const pr = childrenOf(on, 'pull_request', prIndent) ?? [];
    const types = listItems(
      inlineValue(pr, 'types', prIndent + 2),
      childrenOf(pr, 'types', prIndent + 2),
    );
    for (const t of ['opened', 'edited', 'synchronize', 'reopened', 'ready_for_review']) {
      if (!types.includes(t)) problems.push(`pull_request types lack "${t}"`);
    }
    const branches = listItems(
      inlineValue(pr, 'branches', prIndent + 2),
      childrenOf(pr, 'branches', prIndent + 2),
    );
    if (branches.join() !== 'main')
      problems.push(`pull_request branches must be exactly [main], got [${branches}]`);
    if (pr.some((l) => /^(paths|paths-ignore|branches-ignore):/.test(l.text))) {
      problems.push(
        'pull_request has a path or branch filter, so the required check could stay pending',
      );
    }
  }

  // Permissions: read-only by default, write only on the label job.
  const top = permissionsOf(lines, 0);
  if (top === null) problems.push('no top-level permissions: block');
  else if (JSON.stringify(top) !== JSON.stringify({ contents: 'read' })) {
    problems.push(
      `top-level permissions must be exactly { contents: read }, got ${JSON.stringify(top)}`,
    );
  }
  const jobs = jobsOf(lines);
  const policyJob = jobs['pr-policy'];
  const labelJob = jobs['security-label'];
  if (!policyJob) problems.push('no job with the id "pr-policy" (the status name)');
  if (!labelJob) problems.push('no job with the id "security-label"');
  if (policyJob) {
    // INFRA-14f: the job holds no token and calls no API, so its permissions are `contents: read` and nothing
    // else. The 14e allowance for `pull-requests: read` is gone; any other key, above all a write, is refused.
    const perms = permissionsOf(policyJob, 4);
    const permsOk =
      perms !== null && JSON.stringify(perms) === JSON.stringify({ contents: 'read' });
    if (!permsOk) {
      problems.push(
        `job pr-policy must declare permissions { contents: read } and nothing else, got ${JSON.stringify(perms)}`,
      );
    }
    const name = inlineValue(policyJob, 'name', 4);
    if (name !== null && name.replace(/^['"]|['"]$/g, '') !== 'pr-policy') {
      problems.push(`job pr-policy has display name "${name}", which would change the status name`);
    }
    const jobText = policyJob.map((l) => l.text).join('\n');
    for (const [variable, expr] of [
      ['PR_TITLE', 'github.event.pull_request.title'],
      ['PR_BODY', 'github.event.pull_request.body'],
      ['PR_HEAD_REF', 'github.event.pull_request.head.ref'],
    ]) {
      if (
        !new RegExp(`${variable}:\\s*\\$\\{\\{\\s*${expr.replaceAll('.', '\\.')}\\s*\\}\\}`).test(
          jobText,
        )
      ) {
        problems.push(`job pr-policy must set env ${variable}: \${{ ${expr} }}`);
      }
    }
    if (!/scripts\/pr-policy\.mjs\s+check\b/.test(jobText))
      problems.push('job pr-policy does not run "scripts/pr-policy.mjs check"');
  }
  if (labelJob) {
    const perms = permissionsOf(labelJob, 4) ?? {};
    for (const [k, v] of [
      ['pull-requests', 'write'],
      ['issues', 'write'],
    ]) {
      if (perms[k] !== v) problems.push(`job security-label must declare ${k}: ${v}`);
    }
    const extra = Object.keys(perms).filter(
      (k) => !['contents', 'pull-requests', 'issues'].includes(k),
    );
    if (extra.length)
      problems.push(`job security-label has unexpected permissions: ${extra.join(',')}`);
    if (perms.contents !== undefined && perms.contents !== 'read')
      problems.push('job security-label must not write contents');
    const guard = inlineValue(labelJob, 'if', 4) ?? '';
    const sameRepo =
      /github\.event\.pull_request\.head\.repo\.full_name\s*==\s*github\.repository/.test(guard) ||
      /github\.event\.pull_request\.head\.repo\.full_name\s*==\s*github\.event\.pull_request\.base\.repo\.full_name/.test(
        guard,
      ) ||
      /github\.event\.pull_request\.head\.repo\.id\s*==\s*github\.event\.pull_request\.base\.repo\.id/.test(
        guard,
      );
    if (!sameRepo)
      problems.push(
        'job security-label must run only when the head repository equals the base repository (if:)',
      );
    const jobText = labelJob.map((l) => l.text).join('\n');
    if (!/scripts\/pr-policy\.mjs\s+label\b/.test(jobText))
      problems.push('job security-label does not run "scripts/pr-policy.mjs label"');

    // The labeller that runs next to a write token must be main's copy, not the PR author's.
    const checkouts = stepsOf(labelJob).filter((st) =>
      (inlineValue(st, 'uses', 8) ?? '').startsWith('actions/checkout@'),
    );
    const baseSha = /^\$\{\{\s*github\.event\.pull_request\.base\.sha\s*\}\}$/;
    if (!checkouts.length || !checkouts.every((st) => baseSha.test(stepWith(st, 'ref') ?? ''))) {
      problems.push(
        'job security-label must check out the base commit: every actions/checkout step needs with: ref: ${{ github.event.pull_request.base.sha }}, so it runs the labeller from main, not from the PR',
      );
    }
  }
  problems.push(...tokenProblems(lines, jobs));
  problems.push(...pipefailProblems(text), ...forkNoticeProblems(lines, jobs));
  for (const [id, jobLines] of Object.entries(jobs)) {
    if (
      id !== 'security-label' &&
      permissionsOf(jobLines, 4) &&
      /write/.test(JSON.stringify(permissionsOf(jobLines, 4)))
    ) {
      problems.push(`job ${id} has a write permission; only security-label may`);
    }
  }

  // Concurrency: one group per PR, newest edit wins.
  const concurrency = childrenOf(lines, 'concurrency') ?? [];
  const group = concurrency.find((l) => l.text.startsWith('group:'))?.text ?? '';
  const cancel = concurrency.find((l) => l.text.startsWith('cancel-in-progress:'))?.text ?? '';
  if (!/github\.event\.pull_request\.number|github\.head_ref|github\.ref\b/.test(group)) {
    problems.push(
      'concurrency.group must include the PR number (or ref), so each PR has its own group',
    );
  }
  if (!/cancel-in-progress:\s*true\s*$/.test(cancel))
    problems.push('concurrency.cancel-in-progress must be true');

  // No secret except the per-run token.
  for (const m of text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)) {
    if (m[1] !== 'GITHUB_TOKEN') problems.push(`uses secrets.${m[1]}; 14a uses only GITHUB_TOKEN`);
  }

  problems.push(...supplyChainProblems(text), ...injectionProblems(text));
  return problems;
}

const workflowFiles = () =>
  readdirSync(WORKFLOWS)
    .filter((f) => /\.ya?ml$/.test(f))
    .sort();

describe('@INFRA-14a The workflow checker accepts a good sample and reports every break in a bad one (@unit)', () => {
  test('@INFRA-14a the good sample has no problems', () => {
    assert.deepEqual(prPolicyProblems(fixture('good-pr-policy.yml')), []);
  });

  test('@INFRA-14a the bad sample is reported for each rule it breaks', () => {
    const problems = prPolicyProblems(fixture('bad-pr-policy.yml')).join('\n');
    for (const expected of [
      /types lack "edited"/,
      /branches must be exactly \[main\]/,
      /path or branch filter/,
      /no top-level permissions/,
      /job pr-policy must declare permissions/,
      /job security-label must declare pull-requests: write/,
      /must run only when the head repository equals the base repository/,
      /not pinned to a 40-character commit SHA/,
      /interpolates untrusted context/,
      /concurrency\.group/,
      /cancel-in-progress must be true/,
      /secrets\.DEPLOY_KEY/,
      /does not run "scripts\/pr-policy\.mjs check"/,
      /must check out the base commit/,
      /token is on a step that runs scripts\/pr-policy\.mjs/,
      /job pr-policy line \d+: the token is on a step that does not call gh api/,
      /job security-label has no step that calls gh api with the token/,
      /workflow-level env:, so every step sees it/,
      /a step pipes but has neither/,
      /no step in a read-only job writes the fork notice/,
    ]) {
      assert.match(problems, expected, `checker missed: ${expected}\nreported:\n${problems}`);
    }
  });

  test('@INFRA-14a the pr-policy job may declare contents: read and nothing else (INFRA-14f removes the pull-requests: read allowance)', () => {
    const good = fixture('good-pr-policy.yml');
    const withExtra = (extra) =>
      good.replace(
        '    permissions:\n      contents: read\n    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n      - name: Check',
        `    permissions:\n      contents: read\n${extra}    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1\n      - name: Check`,
      );
    for (const extra of [
      '      pull-requests: read\n',
      '      pull-requests: write\n',
      '      issues: read\n',
    ]) {
      const text = withExtra(extra);
      assert.notEqual(text, good, `the mutation changed nothing: ${extra.trim()}`);
      assert.match(
        prPolicyProblems(text).join('\n'),
        /job pr-policy must declare permissions \{ contents: read \} and nothing else/,
        extra.trim(),
      );
    }
  });

  test('@INFRA-14a a piped step needs shell: bash or set -euo pipefail; quoted pipes and || are not pipes', () => {
    const problems = pipefailProblems(fixture('bad-pipe-no-pipefail.yml'));
    assert.equal(problems.length, 3, problems.join('\n'));
    assert.deepEqual(pipefailProblems(fixture('ok-pipefail.yml')), []);
  });

  test('@INFRA-14a the fork notice is required: wrong condition, wrong command or wrong wording is reported', () => {
    const good = fixture('good-pr-policy.yml');
    const mutants = {
      'condition reversed': good.replace(
        'head.repo.full_name != github.repository',
        'head.repo.full_name == github.repository',
      ),
      'not a ::notice:: command': good.replace('::notice::', '::debug::'),
      'wording lost': good.replace('is not added automatically', 'is skipped'),
      'step removed': good.replace(/ {6}- name: Say why[\s\S]*?\n(?= {6}- uses|\n)/, ''),
    };
    for (const [name, text] of Object.entries(mutants)) {
      assert.notEqual(text, good, `${name}: the mutation changed nothing`);
      assert.match(
        prPolicyProblems(text).join('\n'),
        /no step in a read-only job writes the fork notice/,
        name,
      );
    }
  });

  test('@INFRA-14a pull_request_target with a head checkout is reported, without a checkout it is not', () => {
    assert.equal(targetCheckoutProblems(fixture('bad-target-checkout.yml')).length, 1);
    assert.deepEqual(targetCheckoutProblems(fixture('ok-target-no-checkout.yml')), []);
  });

  // The fixture's trigger is the bare `on: pull_request_target`; the base SHA is safe only under a filter to main
  // (INFRA-14b round 2), so the tests that check a ref use this filtered form unless they say otherwise.
  const FILTERED_TRIGGER = 'on:\n  pull_request_target:\n    branches: [main]';
  const withTrigger = (trigger, ref) => {
    const text = fixture('bad-target-checkout.yml').replace(
      'ref: ${{ github.event.pull_request.head.sha }}',
      `ref: ${ref}`,
    );
    assert.ok(text.includes('on: pull_request_target\n'), 'the fixture trigger changed');
    return text.replace('on: pull_request_target\n', `${trigger}\n`);
  };

  test('@INFRA-14a pull_request_target: a checkout of the base SHA passes, every other PR ref is refused', () => {
    const withRef = (ref) => withTrigger(FILTERED_TRIGGER, ref);
    const base = '${{ github.event.pull_request.base.sha }}';
    assert.deepEqual(targetCheckoutProblems(withRef(base)), [], 'base.sha is the one safe form');
    assert.deepEqual(
      targetCheckoutProblems(withRef('${{github.event.pull_request.base.sha}}')),
      [],
    );
    const refused = {
      'head.sha': '${{ github.event.pull_request.head.sha }}',
      'head.ref': '${{ github.event.pull_request.head.ref }}',
      merge_commit_sha: '${{ github.event.pull_request.merge_commit_sha }}',
      head_ref: '${{ github.head_ref }}',
      'refs/pull/N/head': 'refs/pull/${{ github.event.number }}/head',
      'refs/pull/N/merge': 'refs/pull/7/merge',
      'base.sha_x look-alike': '${{ github.event.pull_request.base.sha_x }}',
      'base.sha.suffix look-alike': '${{ github.event.pull_request.base.sha.x }}',
      'head.sha with a base.sha comment': '${{ github.event.pull_request.head.sha }} # base.sha',
      'base.sha in the wrong place':
        '${{ github.event.pull_request.head.sha || github.event.pull_request.base.sha }}',
      'base.sha followed by head.sha': `${base}${'${{ github.event.pull_request.head.sha }}'}`,
    };
    for (const [name, ref] of Object.entries(refused)) {
      assert.equal(targetCheckoutProblems(withRef(ref)).length, 1, `${name}: must be refused`);
    }
    // A safe ref line does not hide an unsafe one in the same step.
    const both = fixture('bad-target-checkout.yml').replace(
      'ref: ${{ github.event.pull_request.head.sha }}',
      `ref: ${base}\n          ref: refs/pull/7/merge`,
    );
    assert.equal(
      targetCheckoutProblems(both).length,
      1,
      'a second, unsafe ref line is still refused',
    );
  });

  test('@INFRA-14a pull_request_target: a checkout of the base SHA is reported unless the trigger is filtered to main only', () => {
    const base = '${{ github.event.pull_request.base.sha }}';
    const unfiltered = {
      'the bare event name': 'on: pull_request_target',
      'the event with types and no branches filter':
        'on:\n  pull_request_target:\n    types: [opened]',
      'an inline event list': 'on: [pull_request_target]',
      'main and another branch': 'on:\n  pull_request_target:\n    branches: [main, release]',
      'another branch only': 'on:\n  pull_request_target:\n    branches: [develop]',
      'a double-star wildcard': "on:\n  pull_request_target:\n    branches: ['**']",
      'main and a single-star wildcard': "on:\n  pull_request_target:\n    branches: [main, '*']",
      'a prefix wildcard': "on:\n  pull_request_target:\n    branches: ['main*']",
      'branches-ignore instead of branches':
        'on:\n  pull_request_target:\n    branches-ignore: [develop]',
      'a block list with a second branch':
        'on:\n  pull_request_target:\n    branches:\n      - main\n      - release/*',
    };
    for (const [name, trigger] of Object.entries(unfiltered)) {
      const problems = targetCheckoutProblems(withTrigger(trigger, base));
      assert.equal(problems.length, 1, `${name}: a base.sha checkout must be reported`);
    }
    // The same workflow with the filter passes, so the report above is caused by the trigger alone.
    assert.deepEqual(targetCheckoutProblems(withTrigger(FILTERED_TRIGGER, base)), []);
    assert.deepEqual(
      targetCheckoutProblems(
        withTrigger('on:\n  pull_request_target:\n    branches:\n      - main', base),
      ),
      [],
      'the block-list spelling of the main-only filter is accepted',
    );
    // Other events beside pull_request_target do not hide a missing filter.
    assert.equal(
      targetCheckoutProblems(
        withTrigger(
          `on:\n  issues:\n    branches: [main]\n  pull_request_target:\n    types: [opened]`,
          base,
        ),
      ).length,
      1,
      'a branches key under another event is not a filter on pull_request_target',
    );
  });

  test('@INFRA-14a PR text inside a shell comment in a run: block is reported (GitHub still expands it)', () => {
    const problems = injectionProblems(fixture('bad-commented-interpolation.yml'));
    assert.equal(problems.length, 1, problems.join('\n'));
    assert.match(problems[0], /line 10\b/, 'the report points at the run: line');
  });

  test('@INFRA-14a any github.event value but the PR number is reported in a run: block (allowlist)', () => {
    const comment = injectionProblems(fixture('bad-event-comment-body.yml'));
    assert.equal(comment.length, 1, comment.join('\n'));
    assert.match(comment[0], /github\.event\.comment\.body/);

    const whole = injectionProblems(fixture('bad-tojson-event.yml'));
    assert.equal(whole.length, 1, whole.join('\n'));
    assert.match(whole[0], /toJSON\(github\.event\)/);
  });

  test('@INFRA-14a bracket and upper-case spellings of a github.event value do not slip past the allowlist', () => {
    const problems = injectionProblems(fixture('bad-event-evasions.yml'));
    assert.equal(problems.length, 3, problems.join('\n'));
  });

  test('@INFRA-14a PR text in run or script blocks is reported, in env it is not', () => {
    assert.equal(
      injectionProblems(fixture('bad-interpolation.yml')).length,
      2,
      'one run: and one script:',
    );
    assert.deepEqual(injectionProblems(fixture('ok-env-interpolation.yml')), []);
  });
});

describe('@INFRA-14a The pr-policy workflow follows the story rules (@unit)', () => {
  test('@INFRA-14a .github/workflows/pr-policy.yml exists', () => {
    assert.ok(existsSync(PR_POLICY_YML), '.github/workflows/pr-policy.yml does not exist yet');
  });

  test('@INFRA-14a trigger, permissions, label job guard, env passing and concurrency conform', () => {
    const problems = prPolicyProblems(readFileSync(PR_POLICY_YML, 'utf8'));
    assert.deepEqual(problems, [], `pr-policy.yml breaks the story rules:\n${problems.join('\n')}`);
  });
});

describe('@INFRA-14a Every workflow in the repository is pinned and injection-safe (@unit @security)', () => {
  test('@INFRA-14a pr-policy.yml is among the workflow files checked (guards against checking nothing)', () => {
    assert.ok(workflowFiles().includes('pr-policy.yml'), `found ${workflowFiles()}`);
  });

  for (const name of workflowFiles()) {
    test(`@INFRA-14a ${name}: every uses: is a 40-character SHA with a version comment, top-level permissions exist`, () => {
      const problems = supplyChainProblems(readFileSync(join(WORKFLOWS, name), 'utf8'));
      assert.deepEqual(problems, []);
    });

    test(`@INFRA-14a ${name}: no pull_request_target together with a checkout of the PR head`, () => {
      assert.deepEqual(targetCheckoutProblems(readFileSync(join(WORKFLOWS, name), 'utf8')), []);
    });

    test(`@INFRA-14a ${name}: no github.event value but the PR number in a run: or script: block`, () => {
      assert.deepEqual(injectionProblems(readFileSync(join(WORKFLOWS, name), 'utf8')), []);
    });
  }
});

describe('@INFRA-14a The new tests run inside pnpm verify through test:infra-static (@unit)', () => {
  const pkg = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

  test('@INFRA-14a the test:infra-static script runs the INFRA-14a test files', () => {
    const script = pkg().scripts['test:infra-static'];
    const covers = (file) =>
      script.includes(file) || script.includes('tests/infra/INFRA-14a.*.test.mjs');
    for (const file of [
      'tests/infra/INFRA-14a.policy.test.mjs',
      'tests/infra/INFRA-14a.static.test.mjs',
      'tests/infra/INFRA-14a.parity.test.mjs',
    ]) {
      assert.ok(covers(file), `test:infra-static does not run ${file}`);
    }
  });

  test('@INFRA-14a scripts/verify.sh still runs test:infra-static', () => {
    assert.match(readFileSync(join(ROOT, 'scripts', 'verify.sh'), 'utf8'), /\btest:infra-static\b/);
  });
});
