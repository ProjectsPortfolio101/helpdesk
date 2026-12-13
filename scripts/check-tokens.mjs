// Fails when packages/ui/src/styles/theme.css is not a byte-for-byte copy of docs/design/theme.css.
// INFRA-03 (scenario "Theme tokens cannot drift"); docs/design/theme.css is the only master.
// Usage: node scripts/check-tokens.mjs [--root <dir>]. Exit 0 = identical, 1 = drift or a missing file.
// No normalisation of line endings, BOM or whitespace: any byte difference is drift. Node built-ins only.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The master that designers edit, and the copy that the UI package ships (repo-relative). */
const SOURCE = 'docs/design/theme.css';
const COPY = 'packages/ui/src/styles/theme.css';

/**
 * Reads `--root <dir>` from the argument list.
 *
 * @param {readonly string[]} argv arguments after the script name.
 * @returns {string} the absolute root, defaulting to the repository root.
 * @throws {Error} when `--root` has no value or an argument is unknown.
 */
function parseRoot(argv) {
  let root = join(dirname(fileURLToPath(import.meta.url)), '..');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] !== '--root') throw new Error(`unknown argument: ${argv[i]}`);
    if (argv[i + 1] === undefined) throw new Error('--root needs a directory');
    root = argv[i + 1];
    i += 1;
  }
  return resolve(root);
}

/**
 * Compares the two files.
 *
 * @param {string} root directory holding both files.
 * @returns {string[]} one line per problem naming the repo-relative path, empty when identical.
 */
function findDrift(root) {
  const problems = [];
  for (const rel of [SOURCE, COPY]) {
    if (!existsSync(join(root, rel))) problems.push(`${rel}: missing`);
  }
  if (problems.length > 0) return problems;
  const source = readFileSync(join(root, SOURCE));
  const copy = readFileSync(join(root, COPY));
  if (!source.equals(copy)) {
    problems.push(
      `${COPY}: differs from ${SOURCE} (${copy.length} bytes against ${source.length}); copy the master over it`,
    );
  }
  return problems;
}

/** Runs the check and returns the process exit code. */
function main() {
  let root;
  try {
    root = parseRoot(process.argv.slice(2));
  } catch (error) {
    console.error(`check-tokens: ${error.message}`);
    return 1;
  }
  const problems = findDrift(root);
  for (const line of problems) console.error(line);
  if (problems.length > 0) return 1;
  console.log('check-tokens: ok');
  return 0;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
