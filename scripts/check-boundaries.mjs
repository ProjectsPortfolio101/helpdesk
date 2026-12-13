// Fails when a workspace's package.json depends on a @helpdesk/* package the dependency table forbids.
// INFRA-03 (docs/architecture/repo-structure.md, "Dependency rules"); the table is boundaries.json.
// Usage: node scripts/check-boundaries.mjs [--root <dir>]. Exit 0 = clean, 1 = violations (one line each).
// Node built-ins only: a boundary tool that needs a package would itself break the boundaries (decision D2).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Fields of package.json that make a package a dependency of the workspace. */
const DEPENDENCY_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies'];

/** The repository's own rules: `--root` moves the manifests being read, never the rules. */
const RULES_FILE = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'packages',
  'eslint-config',
  'boundaries.json',
);

/**
 * Reads the value of `--root <dir>` from the argument list.
 *
 * @param {readonly string[]} argv arguments after the script name.
 * @returns {string} the absolute root, defaulting to the repository root.
 * @throws {Error} when `--root` has no value or an argument is unknown.
 */
function parseRoot(argv) {
  let root = join(dirname(RULES_FILE), '..', '..');
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] !== '--root') throw new Error(`unknown argument: ${argv[i]}`);
    const value = argv[i + 1];
    if (value === undefined) throw new Error('--root needs a directory');
    root = value;
    i += 1;
  }
  return resolve(root);
}

/**
 * Lists workspace folders from the `packages:` entries of pnpm-workspace.yaml. Only the two entry
 * shapes the repository uses are understood (`dir/*` and a plain `dir`), so no YAML parser is needed.
 *
 * @param {string} root repository root holding pnpm-workspace.yaml.
 * @returns {string[]} repo-relative folders that contain a package.json, sorted.
 */
function workspaceFolders(root) {
  const text = readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8');
  const entries = [...text.matchAll(/^\s+-\s+['"]?([^'"#\s]+)['"]?\s*(?:#.*)?$/gm)].map(
    (m) => m[1],
  );
  const folders = [];
  for (const entry of entries) {
    if (entry.endsWith('/*')) {
      const parent = entry.slice(0, -2);
      if (!existsSync(join(root, parent))) continue;
      for (const child of readdirSync(join(root, parent), { withFileTypes: true })) {
        if (child.isDirectory()) folders.push(`${parent}/${child.name}`);
      }
    } else {
      folders.push(entry);
    }
  }
  return folders
    .filter((f) => existsSync(join(root, f, 'package.json')))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * Checks every workspace manifest against the table.
 *
 * Invariants: a workspace missing from the table is itself a violation (so the table cannot fall
 * behind the repository); `devOnly` packages may appear only in devDependencies; tooling packages are
 * allowed everywhere; non-@helpdesk dependencies are not this script's business.
 *
 * @param {string} root repository root whose manifests are read.
 * @param {object} rules parsed boundaries.json.
 * @returns {string[]} one human-readable line per violation, empty when clean.
 */
function findViolations(root, rules) {
  const byName = rules.workspaces;
  const violations = [];
  for (const folder of workspaceFolders(root)) {
    const manifest = JSON.parse(readFileSync(join(root, folder, 'package.json'), 'utf8'));
    const rule = byName[manifest.name];
    if (rule === undefined) {
      violations.push(
        `${manifest.name} (${folder}): not in boundaries.json; add it with its allowed @helpdesk/* dependencies`,
      );
      continue;
    }
    for (const field of DEPENDENCY_FIELDS) {
      for (const dep of Object.keys(manifest[field] ?? {})) {
        if (!dep.startsWith('@helpdesk/') || dep === manifest.name) continue;
        if (rules.tooling.includes(dep)) continue;
        if (rules.devOnly.includes(dep)) {
          if (field !== 'devDependencies') {
            violations.push(
              `${manifest.name} (${folder}): ${dep} may only be a devDependency, found in ${field}`,
            );
          }
          // Allowed in devDependencies of any workspace; the ESLint rule keeps it out of non-test source.
          continue;
        }
        if (!rule.allow.includes(dep)) {
          violations.push(
            `${manifest.name} (${folder}): ${field} lists ${dep}, which the dependency table forbids (allowed: ${rule.allow.join(', ') || 'none'})`,
          );
        }
      }
    }
  }
  return violations;
}

/** Runs the check when the file is executed as a script (not when imported). */
function main() {
  let root;
  try {
    root = parseRoot(process.argv.slice(2));
  } catch (error) {
    console.error(`check-boundaries: ${error.message}`);
    return 1;
  }
  const rules = JSON.parse(readFileSync(RULES_FILE, 'utf8'));
  const violations = findViolations(root, rules);
  for (const line of violations) console.error(line);
  if (violations.length > 0) {
    console.error(`check-boundaries: ${violations.length} violation(s)`);
    return 1;
  }
  console.log('check-boundaries: ok');
  return 0;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main();
}
