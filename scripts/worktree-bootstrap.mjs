// worktree-bootstrap: repairs the symbolic links that Claude Code's node_modules copy drops from a new agent
// worktree, then runs one offline pnpm install so pnpm's own pre-run install does not start (INFRA-21,
// decision D45). Run it inside an agent worktree: node scripts/worktree-bootstrap.mjs [--worktree <dir>] [--main <dir>]
//
// Why it exists: the copy keeps only some of the relative links under node_modules/.pnpm/<package>/node_modules,
// so ESLint loads TypeScript 7 instead of the TypeScript 6 compiler it needs and `pnpm lint` exits 2.
// Each missing link is re-created with the exact relative target text the main checkout stores. The main
// checkout is only read. Nothing is written outside the worktree, and a link or folder that is already there is
// never replaced, deleted or compared. The only write the script makes itself is a new link.
//
// Exit codes (precedence 2, 3, 1, 0): 0 done and nothing unresolved; 1 done with unresolved links; 2 refused, could
// not start, or stopped by an unexpected file-system error (message on stderr, no install after it; once links
// were made, the message says they stay and that running again is safe); 3 the install failed (links already
// created stay).
//
// STOP-GAP: delete this script and its INFRA-21 tests once Claude Code copies the links correctly (D45).
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  symlinkSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path';

const INSTALL_ARGS = ['install', '--frozen-lockfile', '--ignore-scripts', '--offline'];

/**
 * Refuses to go on: throws an error whose message the code at the bottom prints on standard error before ending with exit
 * code 2 ("refused or could not start"). Throwing, not exiting here, keeps one place that decides the exit code.
 *
 * @param {string} message what is wrong and what to do about it.
 * @returns {never} always throws.
 */
function stop(message) {
  throw new Error(message);
}

/**
 * Reads `--worktree <dir>` and `--main <dir>`. Anything else is a bad option (exit 2): there is deliberately
 * no option that overwrites or deletes.
 *
 * @param {string[]} argv arguments after the script name.
 * @returns {{ worktree?: string, main?: string }} the folders given, as written.
 */
function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i];
    const value = argv[i + 1];
    if ((name !== '--worktree' && name !== '--main') || value === undefined || value === '') {
      stop(
        `bad option "${name}"; usage: node scripts/worktree-bootstrap.mjs [--worktree <dir>] [--main <dir>]`,
      );
    }
    options[name.slice(2)] = value;
  }
  return options;
}

/** Runs a read-only `git rev-parse` in `cwd`; returns its trimmed output, or null when git fails. */
function gitRevParse(cwd, ...args) {
  const run = spawnSync('git', ['rev-parse', ...args], { cwd, encoding: 'utf8' });
  return run.status === 0 ? run.stdout.trim() : null;
}

/** The real path of `dir` (links resolved), or exit 2 when it is not a readable folder. */
function realFolder(dir, what) {
  try {
    return realpathSync(dir);
  } catch {
    return stop(`cannot find the ${what} folder ${dir}`);
  }
}

/**
 * Whether `child` is the same place as `parent` or below it. Both must be real paths, so a link cannot make
 * a place outside look inside.
 */
function isInside(parent, child) {
  return child === parent || child.startsWith(parent.endsWith(sep) ? parent : `${parent}${sep}`);
}

/** The entries of `dir`, sorted by name so the output is stable. */
function entriesOf(dir) {
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Every link the main checkout has under node_modules/.pnpm/<package>/node_modules: a link directly in a
 * package folder, or directly in a scope folder (a real folder starting with "@") of one. Real folders, such
 * as the package itself, are not entered.
 *
 * @param {string} mainStore the main checkout's node_modules/.pnpm folder.
 * @returns {{ pkg: string, scope: string | null, name: string, target: string }[]} one entry per link, with the
 *   target text exactly as the main checkout stores it.
 */
function mainLinks(mainStore) {
  const found = [];
  for (const pkgEntry of entriesOf(mainStore)) {
    const folder = join(mainStore, pkgEntry.name, 'node_modules');
    if (!pkgEntry.isDirectory() || !lstatSync(folder, { throwIfNoEntry: false })?.isDirectory())
      continue;
    for (const entry of entriesOf(folder)) {
      if (entry.isSymbolicLink()) {
        found.push({
          pkg: pkgEntry.name,
          scope: null,
          name: entry.name,
          target: readlinkSync(join(folder, entry.name)),
        });
      } else if (entry.isDirectory() && entry.name.startsWith('@')) {
        for (const inner of entriesOf(join(folder, entry.name))) {
          if (!inner.isSymbolicLink()) continue;
          const target = readlinkSync(join(folder, entry.name, inner.name));
          found.push({ pkg: pkgEntry.name, scope: entry.name, name: inner.name, target });
        }
      }
    }
  }
  return found;
}

/**
 * Decides what happens to one link and, when it is safe, creates it. Order matters: the boundary check comes
 * first so that nothing is ever looked up, let alone written, through a folder that leads out of the worktree.
 *
 * @param {{ pkg: string, scope: string | null, name: string, target: string }} link the main checkout's link.
 * @param {{ main: string, worktree: string, realWorktree: string }} where the two checkouts are.
 * @returns {{ result: 'created' | 'present' | 'unresolved', path: string, reason?: string }} what was done;
 *   `path` is the place in the worktree.
 */
function repairLink(link, { main, worktree, realWorktree }) {
  const rel = [
    'node_modules',
    '.pnpm',
    link.pkg,
    'node_modules',
    ...(link.scope ? [link.scope] : []),
  ];
  const parent = join(worktree, ...rel);
  const path = join(parent, link.name);

  let realParent;
  try {
    realParent = realpathSync(parent);
  } catch {
    return { result: 'unresolved', path, reason: 'worktree-folder-missing' };
  }
  if (!isInside(realWorktree, realParent))
    return { result: 'unresolved', path, reason: 'outside-worktree' };

  if (lstatSync(join(realParent, link.name), { throwIfNoEntry: false }))
    return { result: 'present', path };

  // The place the target names, worked out from where the link would sit. The boundary comes before any lookup
  // of that place, so a target that leaves the worktree (more "..", or a main checkout laid out deeper than
  // the worktree) is never probed, let alone linked to, and is reported as outside whether it exists or not.
  if (!isInside(realWorktree, resolve(realParent, link.target)))
    return { result: 'unresolved', path, reason: 'outside-worktree' };

  // existsSync follows the link, so a link that dangles in the main checkout is not copied as a dangling one.
  const mainPath = join(main, ...rel, link.name);
  if (!existsSync(mainPath)) return { result: 'unresolved', path, reason: 'main-target-missing' };

  // A relative target is resolved from the folder that holds the link, as the operating system does.
  if (isAbsolute(link.target) || !existsSync(resolve(realParent, link.target))) {
    return { result: 'unresolved', path, reason: 'worktree-folder-missing' };
  }
  symlinkSync(link.target, join(realParent, link.name));
  return { result: 'created', path };
}

/**
 * The whole run. Any error it throws, a refusal from `stop()` or an unexpected file-system error (EACCES, a
 * race), is caught below: it is reported as one line and exit 2, never as a stack trace, because a
 * crash exits 1 and exit 1 is the normal "links left unresolved" result (D46).
 *
 * @returns {number} the exit code: 0, 1 or 3 (a throw becomes 2 below).
 */
function run() {
  const options = parseArgs(process.argv.slice(2));

  const worktreeInput = options.worktree ?? gitRevParse(process.cwd(), '--show-toplevel');
  if (!worktreeInput)
    stop('not inside a git checkout; run it inside an agent worktree or pass --worktree <dir>');
  const worktree = realFolder(worktreeInput, 'worktree');

  let mainInput = options.main;
  if (!mainInput) {
    // The shared .git folder sits directly inside the main checkout; a bare or renamed git folder is not handled.
    const common = gitRevParse(worktree, '--path-format=absolute', '--git-common-dir');
    if (!common || basename(common) !== '.git')
      stop('cannot find the main checkout; pass --main <dir>');
    mainInput = dirname(common);
  }
  const main = realFolder(mainInput, 'main checkout');

  // Checked before anything is read or started, so a refused run leaves no trace.
  // A worktree that holds the main checkout is as wrong as the main checkout itself: its node_modules would be
  // the one being "repaired" from a copy of itself.
  if (main === worktree || isInside(worktree, main)) {
    stop(`refusing to run in the main checkout (${worktree}); run it inside an agent worktree`);
  }

  const mainStore = join(main, 'node_modules', '.pnpm');
  if (!lstatSync(mainStore, { throwIfNoEntry: false })?.isDirectory()) {
    stop(`the main checkout has no node_modules/.pnpm folder (${mainStore}); install there first`);
  }

  const counts = { created: 0, present: 0, unresolved: 0 };
  try {
    for (const link of mainLinks(mainStore)) {
      const done = repairLink(link, { main, worktree, realWorktree: worktree });
      counts[done.result] += 1;
      if (done.result === 'unresolved')
        process.stdout.write(`unresolved: ${done.path} (${done.reason})\n`);
    }
  } catch (error) {
    // The links made before the error are real and are not undone. Say so, and that a second run is safe (it
    // counts them as present and never replaces one), so the reader does not clean up by hand or fear a retry.
    // repairLink creates its link as its last step, so a link is counted only once it exists.
    const message = error instanceof Error ? error.message : String(error);
    if (counts.created === 0) throw error;
    throw new Error(
      `${message}. Links already made stay in place; running the script again is safe (made so far: ${counts.created}).`,
    );
  }

  // One install, after every link exists: it rewrites node_modules/.pnpm-workspace-state-v1.json, which still holds
  // the main checkout's paths and would otherwise make pnpm start its own install (and fail on the lefthook step).
  const install = spawnSync('pnpm', INSTALL_ARGS, {
    cwd: worktree,
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  const installed = install.status === 0;
  // spawnSync reports "pnpm could not be started" (not installed, not on PATH) in `error`, with status null.
  if (install.error) process.stderr.write(`worktree-bootstrap: ${install.error.message}\n`);

  process.stdout.write(
    `worktree-bootstrap: created=${counts.created} present=${counts.present} unresolved=${counts.unresolved} install=${installed ? 'ok' : 'failed'}\n`,
  );
  return !installed ? 3 : counts.unresolved > 0 ? 1 : 0;
}

// exitCode, not process.exit(): the summary line is written first and a piped stdout must be flushed, not cut off.
try {
  process.exitCode = run();
} catch (error) {
  process.stderr.write(
    `worktree-bootstrap: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 2;
}
