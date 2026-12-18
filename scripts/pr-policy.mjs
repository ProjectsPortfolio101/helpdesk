// PR policy check and security-label step for GitHub pull requests (INFRA-14a, issue #262).
// Pure functions plus a thin CLI: `node scripts/pr-policy.mjs check|label`. Node built-ins only.
// INFRA-14e (issue #274) adds the docs-only exemption: a `docs/` or `design/` head with no story ID passes only
// when every changed file is CHANGELOG.md or under docs/ (the lists are in .github/pr-policy.json).
// INFRA-14f (issue #293) feeds that rule from a NUL-separated names file that git wrote for the exact head
// commit, and accepts only clean paths (no empty, "." or ".." segment, no backslash, no control character).
// Why it exists: scripts/merge-gate.sh is the last place a malformed PR body is noticed, and the `security`
// label (which switches on the security gate) was applied by hand. This moves both to the moment a PR opens.
//
// Security decisions (read before editing):
//  - PR title, body, head ref, labels and file names are untrusted text. They reach this script only through
//    environment variables and a file, are only ever compared and never executed: no child process, no
//    eval, no dynamic code. A test greps this file for those.
//  - Output never repeats PR text. GitHub Actions reads workflow commands (lines starting with "::") from a
//    step's stdout, so echoing a hostile title could mask values or set variables. Messages hold rule ids,
//    fixed wording, counts and values from the policy file only. There are two exceptions. The story ID,
//    which HEAD_SOURCE limits to letters, digits and "-". And the rule exempt-branch-touches-code, which
//    names the first offending file path: it is percent-encoded (every character outside A-Z a-z 0-9 . _ / -
//    becomes its UTF-8 bytes as %XX, so a line feed is %0A and a colon is %3A) inside double quotes after
//    the fixed text "- exempt-branch-touches-code:", so the path stays on one line and no line of the
//    output can start with "::".
//  - A docs-only exemption relaxes a check, so every doubt fails: a path that is not clean, a path outside
//    the lists (case-sensitive, whole-prefix) and a rename's old name (git lists both names) all count
//    against the PR, and a names file that is missing, unreadable, not NUL-terminated or not UTF-8 ends the
//    command with exit code 2, never with a pass.

import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The four constants below must equal those in scripts/merge-gate.sh. INFRA-14a.parity.test.mjs reads the
// gate and fails if either side changes alone, so a PR that passes this check cannot fail the gate on them.

/** The gate's closing-keyword regex (flags `i`), with POSIX `[[:space:]]` written as `\s`. */
export const CLOSE_KEYWORD_SOURCE = '(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s+#[0-9]+';
/** Text the gate looks for (`grep -q`) to find the scenario-to-test table header. */
export const SCENARIO_TABLE_TEXT = '| Scenario';
/** Placeholder markers the gate refuses (`grep -Eq`), case-sensitive. */
export const TODO_SOURCE = 'TODO|TBD';
/** Head branches the gate merges; group 2 is the story ID. */
export const HEAD_SOURCE = '^(story|design|adr)/([A-Z]+-[0-9]+[a-z]?)-';

/** The ids of every rule the check can report, as they appear in failure messages. */
export const RULE_IDS = Object.freeze([
  'missing-closes',
  'closes-not-first',
  'missing-scenario-table',
  'todo-marker',
  'title-id-mismatch',
  'title-format',
  'unknown-branch-kind',
  'exempt-branch-touches-code',
  'file-list-truncated',
]);

/** What each rule means for the person who must fix the PR. Fixed text: never built from PR content. */
const EXPLANATIONS = {
  'missing-closes': 'the body needs a line that starts with "Closes #<issue number>".',
  'closes-not-first':
    'another closing keyword (close, fix, resolve plus #<number>) appears before the "Closes #" line; the merge gate reads the first one.',
  'missing-scenario-table': `the body needs the scenario table, a line containing "${SCENARIO_TABLE_TEXT}".`,
  'todo-marker': 'the body still contains TODO or TBD.',
  'title-id-mismatch': 'the title starts with a different story ID than the branch name.',
  'title-format': 'the title must read "<ID>: <story title>", with the ID from the branch name.',
  'unknown-branch-kind':
    'the branch must start with story/, design/ or adr/ followed by <ID>- (or an exempt prefix from .github/pr-policy.json).',
  'exempt-branch-touches-code':
    'a docs/ or design/ branch may change only CHANGELOG.md and files under docs/; give the PR a story branch and a story body, or move the other change out. First offending path:',
  'file-list-truncated':
    'GitHub listed fewer changed files than the PR has, so the list cannot prove the PR is docs-only (the API lists at most 3,000 entries).',
};

/** Raised for usage and input errors; the CLI turns it into exit code 2. */
class UsageError extends Error {}

/**
 * Whether one line of a PR body is the closing line: it starts with `Closes #` and then a digit.
 * A trailing CR (a body saved by the GitHub web editor uses CRLF) is not part of the line.
 *
 * @param {string} line one line of the body, already split on LF.
 * @returns {boolean}
 */
function isClosingLine(line) {
  return /^Closes #[0-9]/.test(line.replace(/\r$/, ''));
}

/**
 * Finds the docs-only head prefix of a PR, if its head is a docs-only candidate.
 *
 * A candidate starts with one of `policy.docsOnlyExempt.headPrefixes` and does not carry a story ID
 * (HEAD_SOURCE), because a head with an ID is held to the story rules first, as in INFRA-14a. A policy
 * without `docsOnlyExempt` has no candidates.
 *
 * @param {string} head the head branch name.
 * @param {{ docsOnlyExempt?: { headPrefixes: string[] } }} policy parsed `.github/pr-policy.json`.
 * @returns {string | null} the matching prefix, or null.
 */
export function docsOnlyPrefix(head, policy) {
  if (new RegExp(HEAD_SOURCE).test(head)) return null;
  return policy.docsOnlyExempt?.headPrefixes.find((prefix) => head.startsWith(prefix)) ?? null;
}

/**
 * Whether a changed name is a plain path inside the repository: not empty, not absolute, no backslash, no
 * Unicode control character (category Cc, U+0000 to U+001F and U+007F to U+009F), and no segment (split on
 * "/") that is empty, "." or "..". Only a whole segment of dots counts, so "docs/..notes.md" is clean.
 *
 * Why: a prefix test alone lets "docs/../apps/x" through, and a name with a backslash or a control
 * character is read differently by different tools. A name that is not clean is never docs-only.
 *
 * @param {unknown} path one changed name.
 * @returns {boolean} false for anything that is not a string.
 */
export function isCleanPath(path) {
  if (typeof path !== 'string' || /[\\\p{Cc}]/u.test(path)) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * Percent-encodes a path for printing: every character outside A-Z, a-z, 0-9, ".", "_", "/" and "-" is
 * written as its UTF-8 bytes, each as "%" and two upper-case hex digits ("%" itself becomes "%25"). The
 * result holds only those safe characters and "%", so it cannot carry a line feed or start a "::" line.
 *
 * @param {string} path the text to encode.
 * @returns {string} the encoded text; a path of safe characters comes back unchanged.
 */
export function encodePath(path) {
  const encoder = new TextEncoder();
  return Array.from(path, (char) =>
    /^[A-Za-z0-9._/-]$/.test(char)
      ? char
      : Array.from(
          encoder.encode(char),
          (byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`,
        ).join(''),
  ).join('');
}

/**
 * The first name in the list that is not a clean path, or is neither an allowed file nor under an allowed
 * folder. Names are read in git order. A rename is two names (git runs with --no-renames), so a file moved
 * out of a code folder into docs/ is caught by its old name. Comparison is case-sensitive and whole-prefix.
 *
 * @param {string[]} names
 * @param {{ files: string[], folders: string[] }} allowed
 * @returns {string | null} the path, or null when every name is allowed.
 */
function firstOffendingPath(names, { files, folders }) {
  const allowed = (path) =>
    files.includes(path) || folders.some((folder) => path.startsWith(folder));
  return names.find((name) => !isCleanPath(name) || !allowed(name)) ?? null;
}

/**
 * Applies the title, body and head rules of the merge gate to one PR.
 *
 * Rules run in this order: the head decides the kind; an exempt head is never checked further; a docs-only
 * candidate head (see docsOnlyPrefix) is judged by its file list alone; an unknown head yields the single
 * violation `unknown-branch-kind`; a story head runs the title and body rules, and every broken rule is
 * reported (each rule id at most once).
 *
 * @param {object} input
 * @param {string} input.title the PR title.
 * @param {string} input.body the PR body, "" when GitHub sends none.
 * @param {string} input.head the head branch name.
 * @param {{ exemptPrefixes: string[], docsOnlyExempt?: { headPrefixes: string[], files: string[], folders: string[] } }} input.policy
 *   parsed `.github/pr-policy.json`.
 * @param {string[]} [input.changedNames] every changed name once, in git order (a rename is two names).
 *   Read only for a docs-only candidate head; may be undefined otherwise.
 * @returns {{ passed: boolean, exemptPrefix: string | null, violations: { rule: string, message: string }[], message: string }}
 *   `message` is one string for people. It never repeats the title, body or head; the one thing it can
 *   repeat is the first offending file path, percent-encoded (exempt-branch-touches-code). Each
 *   violation's `message` equals the text printed after its rule id.
 * @throws {UsageError} for a docs-only candidate whose names are not a list of strings: the answer must be
 *   an error, never a pass.
 */
export function checkPr({ title, body, head, policy, changedNames }) {
  const headMatch = new RegExp(HEAD_SOURCE).exec(head);

  if (!headMatch) {
    const exemptPrefix = policy.exemptPrefixes.find((prefix) => head.startsWith(prefix)) ?? null;
    if (exemptPrefix !== null) {
      return {
        passed: true,
        exemptPrefix,
        violations: [],
        message: `pr-policy: exempt because of the prefix "${exemptPrefix}"; no story to check.`,
      };
    }
    const docsPrefix = docsOnlyPrefix(head, policy);
    if (docsPrefix !== null) return checkDocsOnly(docsPrefix, policy.docsOnlyExempt, changedNames);
    return finish([{ rule: 'unknown-branch-kind', message: EXPLANATIONS['unknown-branch-kind'] }]);
  }

  const violations = [];
  const add = (rule) => violations.push({ rule, message: EXPLANATIONS[rule] });

  // The ID is limited by HEAD_SOURCE to [A-Za-z0-9-], so it is safe to place in a regex and a message.
  const id = headMatch[2];
  if (!new RegExp(`^${id}: .+`).test(title)) {
    add(/^[A-Z]+-[0-9]+[a-z]?: .+/.test(title) ? 'title-id-mismatch' : 'title-format');
  }

  // Line by line, as grep does: `\s` would otherwise let "Closes\n#5" match across a line end.
  const lines = body.split('\n');
  const closingIndex = lines.findIndex(isClosingLine);
  if (closingIndex === -1) {
    add('missing-closes');
  } else {
    const keyword = new RegExp(CLOSE_KEYWORD_SOURCE, 'i');
    const firstKeywordIndex = lines.findIndex((line) => keyword.test(line));
    if (firstKeywordIndex !== closingIndex) add('closes-not-first');
  }
  if (!body.includes(SCENARIO_TABLE_TEXT)) add('missing-scenario-table');
  if (new RegExp(TODO_SOURCE).test(body)) add('todo-marker');

  return finish(violations);
}

/**
 * Judges a docs-only candidate by its changed names.
 *
 * @param {string} prefix the matching head prefix, reported as the reason for the exemption.
 * @param {{ files: string[], folders: string[] }} allowed
 * @param {unknown} names the changed names, validated here.
 * @returns {ReturnType<typeof checkPr>} passes only when every name is a clean, allowed path. An empty
 *   list passes: the PR changes no file, so nothing can hide.
 * @throws {UsageError} when `names` is not an array of strings.
 */
function checkDocsOnly(prefix, allowed, names) {
  if (!Array.isArray(names) || !names.every((name) => typeof name === 'string')) {
    throw new UsageError('the changed-file names must be a list of strings');
  }
  const offending = firstOffendingPath(names, allowed);
  if (offending !== null) {
    // Percent-encoding keeps a hostile name on one line (see the header), so it cannot start a "::" line.
    const message = `${EXPLANATIONS['exempt-branch-touches-code']} "${encodePath(offending)}"`;
    return finish([{ rule: 'exempt-branch-touches-code', message }]);
  }
  return {
    passed: true,
    exemptPrefix: prefix,
    violations: [],
    message: `pr-policy: exempt because of the prefix "${prefix}" (docs-only: every changed file is CHANGELOG.md or under docs/).`,
  };
}

/**
 * Builds the people-readable failure text for a list of violations.
 *
 * @param {{ rule: string, message: string }[]} violations at least one.
 * @returns {string}
 */
function finishMessage(violations) {
  const lines = violations.map(({ rule, message }) => `- ${rule}: ${message}`);
  return `pr-policy: failed, ${violations.length} rule(s) broken.\n${lines.join('\n')}`;
}

/**
 * Builds the result object for a story or unknown-kind PR.
 *
 * @param {{ rule: string, message: string }[]} violations
 * @returns {{ passed: boolean, exemptPrefix: null, violations: { rule: string, message: string }[], message: string }}
 */
function finish(violations) {
  if (violations.length === 0) {
    return {
      passed: true,
      exemptPrefix: null,
      violations,
      message:
        'pr-policy: passed. The title, closing line and scenario table follow the merge gate.',
    };
  }
  return { passed: false, exemptPrefix: null, violations, message: finishMessage(violations) };
}

/** Per-glob-segment regular expressions, built once: `*` stays inside one path segment. */
const segmentCache = new Map();

/**
 * @param {string} segment one segment of a glob, without "/".
 * @returns {RegExp} anchored regex where `*` is any run of characters and everything else is literal.
 */
function segmentRegExp(segment) {
  let re = segmentCache.get(segment);
  if (!re) {
    const body = segment
      .split(/\*+/)
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('[^/]*');
    re = new RegExp(`^${body}$`);
    segmentCache.set(segment, re);
  }
  return re;
}

/**
 * Matches a repo-relative path against one glob of `.github/pr-policy.json`.
 *
 * `**` as a whole segment matches zero or more directories (a trailing `**` needs at least one more
 * segment, a file). `*` matches any characters inside one segment, never "/". Every other character is
 * literal, so "." is a dot. The whole path must match. No braces and no `?`.
 *
 * @param {string} path repo-relative path with "/" separators.
 * @param {string} glob the pattern.
 * @returns {boolean}
 */
export function matchesGlob(path, glob) {
  const pathParts = path.split('/');
  const globParts = glob.split('/');

  const walk = (gi, pi) => {
    if (gi === globParts.length) return pi === pathParts.length;
    if (globParts[gi] === '**') {
      if (gi === globParts.length - 1) return pi < pathParts.length;
      for (let skip = pi; skip <= pathParts.length; skip += 1) {
        if (walk(gi + 1, skip)) return true;
      }
      return false;
    }
    if (pi === pathParts.length) return false;
    return segmentRegExp(globParts[gi]).test(pathParts[pi]) && walk(gi + 1, pi + 1);
  };
  return walk(0, 0);
}

/**
 * Decides whether the `security` label must be added to a PR. It never asks for a removal: once a PR is
 * marked security the label stays, so an edit cannot switch the security gate off.
 *
 * @param {object} input
 * @param {string[]} input.changedFiles repo-relative paths; a rename lists both names.
 * @param {string[]} input.labels the PR's current label names.
 * @param {string[]} input.securityPaths globs from the policy file.
 * @returns {{ add: string[], remove: string[], message: string }} `remove` is always `[]`. `add` is
 *   `["security"]` whenever a changed file matches, even if the label is present (the API call is
 *   idempotent). The message never repeats a file name.
 */
export function securityLabelStep({ changedFiles, labels, securityPaths }) {
  const hit = changedFiles.some((file) => securityPaths.some((glob) => matchesGlob(file, glob)));
  const has = labels.includes('security');
  let message;
  if (hit) {
    message = has
      ? 'security-label: a security path changed; the "security" label is already on the PR.'
      : 'security-label: a security path changed; the "security" label is wanted.';
  } else if (has) {
    message =
      'security-label: no security path changed now, but the "security" label is kept; automation never removes it.';
  } else {
    message = 'security-label: no security path changed; no label needed.';
  }
  return { add: hit ? ['security'] : [], remove: [], message };
}

/**
 * @param {string} name environment variable name.
 * @returns {string} its value.
 * @throws {UsageError} when it is unset or empty.
 */
function requiredEnv(name) {
  const value = process.env[name];
  if (value === undefined || value === '') throw new UsageError(`${name} is required`);
  return value;
}

/**
 * Reads and validates the policy file. An explicit PR_POLICY_PATH that is relative is resolved against
 * the repository root (the folder above this script), never the working directory.
 *
 * @returns {{ exemptPrefixes: string[], securityPaths: string[], docsOnlyExempt?: { headPrefixes: string[], files: string[], folders: string[] } }}
 * @throws {UsageError} when the file is unreadable, not JSON, lacks the two string lists, or holds a
 *   `docsOnlyExempt` whose three lists are not lists of non-empty strings, or whose `folders` has an entry
 *   that does not end in "/". The key may be absent (no docs-only exemption then, the stricter reading).
 */
function loadPolicy() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const path = resolve(root, process.env.PR_POLICY_PATH || '.github/pr-policy.json');
  let policy;
  try {
    policy = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new UsageError(`cannot read the policy file: ${error.code ?? 'invalid JSON'}`);
  }
  for (const key of ['exemptPrefixes', 'securityPaths']) {
    const list = policy?.[key];
    if (!Array.isArray(list) || !list.every((item) => typeof item === 'string' && item !== '')) {
      throw new UsageError(`the policy file needs "${key}" as a list of non-empty strings`);
    }
  }
  if (policy.docsOnlyExempt !== undefined) {
    for (const key of ['headPrefixes', 'files', 'folders']) {
      const list = policy.docsOnlyExempt?.[key];
      if (!Array.isArray(list) || !list.every((item) => typeof item === 'string' && item !== '')) {
        throw new UsageError(
          `the policy file needs "docsOnlyExempt.${key}" as a list of non-empty strings`,
        );
      }
    }
    // A folder "docs" (no slash) would also match "docs-evil/x" in a whole-prefix test, so refuse it.
    if (!policy.docsOnlyExempt.folders.every((folder) => folder.endsWith('/'))) {
      throw new UsageError(
        'the policy file needs every "docsOnlyExempt.folders" entry to end in "/"',
      );
    }
  }
  return policy;
}

/**
 * Reads the docs-only input: the names file named by PR_CHANGED_NAMES_PATH, as `git diff -z --name-only`
 * writes it. Every name is followed by one NUL byte, so a name that holds a line feed stays one name.
 *
 * @returns {{ changedNames: string[] }} empty for an empty file (the PR changes no file).
 * @throws {UsageError} when the variable is unset or empty, the file is missing or unreadable, a non-empty
 *   file does not end in NUL (it may have been cut short), or the bytes are not valid UTF-8.
 */
function readDocsOnlyInputs() {
  const path = requiredEnv('PR_CHANGED_NAMES_PATH');
  let bytes;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    throw new UsageError(`cannot read the changed-file names: ${error.code ?? 'error'}`);
  }
  if (bytes.length > 0 && bytes.at(-1) !== 0) {
    throw new UsageError('the changed-file names must each end with a NUL byte');
  }
  let text;
  try {
    // ignoreBOM keeps a leading U+FEFF as part of the first name, so it is judged and not silently dropped.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new UsageError('the changed-file names must be valid UTF-8');
  }
  const names = text.split('\0');
  names.pop(); // the piece after the last NUL (or the only piece of an empty file) is empty by construction
  return { changedNames: names };
}

/**
 * Runs one CLI command and returns what to print and the exit code.
 *
 * @param {string | undefined} command `check` or `label`.
 * @returns {{ out: string, code: number }}
 * @throws {UsageError} for a bad command or missing input.
 */
function runCommand(command) {
  if (command === 'check') {
    const title = requiredEnv('PR_TITLE');
    const head = requiredEnv('PR_HEAD_REF');
    const body = process.env.PR_BODY ?? '';
    const policy = loadPolicy();
    // Only a docs-only candidate needs the names; every other head ignores them, even when they are bad.
    const docsInputs = docsOnlyPrefix(head, policy) === null ? {} : readDocsOnlyInputs();
    const result = checkPr({ title, body, head, policy, ...docsInputs });
    return { out: result.message, code: result.passed ? 0 : 1 };
  }
  if (command === 'label') {
    const filesPath = requiredEnv('PR_CHANGED_FILES_PATH');
    const rawLabels = process.env.PR_LABELS ?? '';
    let labels;
    try {
      labels = rawLabels === '' ? [] : JSON.parse(rawLabels);
    } catch {
      throw new UsageError('PR_LABELS must be a JSON array of strings');
    }
    if (!Array.isArray(labels) || !labels.every((label) => typeof label === 'string')) {
      throw new UsageError('PR_LABELS must be a JSON array of strings');
    }
    let changedFiles;
    try {
      changedFiles = readFileSync(filesPath, 'utf8')
        .split('\n')
        .map((line) => line.replace(/\r$/, ''))
        .filter((line) => line !== '');
    } catch (error) {
      throw new UsageError(`cannot read the changed-file list: ${error.code ?? 'error'}`);
    }
    const { securityPaths } = loadPolicy();
    const step = securityLabelStep({ changedFiles, labels, securityPaths });
    const lines = [step.message, ...step.add.map((label) => `add-label: ${label}`)];
    return { out: lines.join('\n'), code: 0 };
  }
  throw new UsageError('usage: node scripts/pr-policy.mjs check|label');
}

/** True when this file is the entry point, so importing it in a test does not run the CLI. */
function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url;
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  try {
    const { out, code } = runCommand(process.argv[2]);
    console.log(out);
    process.exitCode = code;
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`pr-policy: ${error.message}`);
    process.exitCode = 2;
  }
}
