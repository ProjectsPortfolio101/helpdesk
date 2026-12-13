// Generates the ESLint import-boundary blocks from boundaries.json (INFRA-03, decision D2). Nothing
// here is hand-edited per rule: change boundaries.json and the blocks follow. The template this
// implements is docs/architecture/templates/lint-boundaries.md.
//
// Why a generator and not one block per rule: ESLint gives a file the LAST matching block's options
// for a rule, so a file that matches two blocks loses the first block's patterns. So every block
// below lists the complete pattern set for its area, computed here by evaluating each rule at one
// sample path of the area. Areas run from general to specific, so the most specific block wins.
import { readFileSync } from 'node:fs';
import tseslint from 'typescript-eslint';

/** @typedef {{ group?: string[], regex?: string, message: string, allowTypeImports?: boolean }} Pattern */

const data = JSON.parse(readFileSync(new URL('./boundaries.json', import.meta.url), 'utf8'));

const ALL_CODE = '**/*.{ts,tsx,js,jsx,mjs,cjs}';
const BASE_RULE = 'no-restricted-imports';
const TWIN_RULE = '@typescript-eslint/no-restricted-imports';

/**
 * Turns the small glob dialect used in boundaries.json (`*`, `**`, `**` + slash) into a RegExp.
 *
 * @param {string} glob a repo-relative glob.
 * @returns {RegExp} a RegExp anchored at both ends.
 */
function globToRegExp(glob) {
  let source = '';
  for (let i = 0; i < glob.length;) {
    if (glob.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 3;
    } else if (glob.startsWith('**', i)) {
      source += '.*';
      i += 2;
    } else if (glob[i] === '*') {
      source += '[^/]*';
      i += 1;
    } else {
      source += glob[i].replace(/[.+?^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${source}$`);
}

/**
 * @param {string} path a repo-relative path.
 * @param {readonly string[]} globs globs in the boundaries.json dialect.
 * @returns {boolean} whether any glob matches the path.
 */
function matchesAny(path, globs) {
  return globs.some((glob) => globToRegExp(glob).test(path));
}

/**
 * The workspace a path belongs to: the longest folder that prefixes it.
 *
 * @param {string} path a repo-relative path.
 * @returns {[string, object] | undefined} the workspace name and its entry, if any.
 */
function workspaceOf(path) {
  return Object.entries(data.workspaces)
    .filter(([, ws]) => path.startsWith(`${ws.folder}/`))
    .sort(([, a], [, b]) => b.folder.length - a.folder.length)[0];
}

/**
 * Every pattern that applies to a file at `path`.
 *
 * @param {{ label: string, allow?: string[], typesOnly?: string[] }} area the area and its overrides.
 * @param {string} path the sample path (a test-file name when `isTest`).
 * @param {boolean} isTest whether the file counts as a test file (`testFiles` in boundaries.json).
 * @returns {Pattern[]} patterns in a stable order.
 */
function patternsAt(area, path, isTest) {
  /** @type {Pattern[]} */
  const patterns = [];
  const owner = workspaceOf(path);
  if (owner !== undefined) {
    const [ownName, ws] = owner;
    const allow = area.allow ?? ws.allow;
    const typesOnly = area.typesOnly ?? ws.typesOnly ?? [];
    for (const name of Object.keys(data.workspaces)) {
      // @helpdesk/testing has its own rule (test files only), and tooling is allowed everywhere.
      if (name === ownName || data.tooling.includes(name) || data.devOnly.includes(name)) continue;
      const group = [name, `${name}/*`];
      if (!allow.includes(name)) {
        patterns.push({
          group,
          message: `${area.label} must not import ${name}: the dependency table in docs/architecture/repo-structure.md forbids it (rules: packages/eslint-config/boundaries.json).`,
        });
      } else if (typesOnly.includes(name)) {
        patterns.push({
          group,
          allowTypeImports: true,
          message: `${area.label} may import ${name} types only: use \`import type\` (dependency table, repo-structure.md).`,
        });
      }
    }
  }
  for (const rule of data.rules) {
    const inScope = rule.only === undefined || matchesAny(path, rule.only);
    const exempt = (rule.except ?? []).some((g) =>
      g === '$tests' ? isTest : matchesAny(path, [g]),
    );
    if (!inScope || exempt) continue;
    patterns.push({
      group: rule.group,
      message: rule.message,
      ...(rule.allowTypeImports ? { allowTypeImports: true } : {}),
    });
  }
  if (owner !== undefined) {
    // Decision D5 is about imports inside a workspace; scripts and tests/infra sit outside any.
    const { maxParentLevels, message } = data.relativeImports;
    patterns.push({ regex: `^\\.\\.(?:/\\.\\.){${maxParentLevels},}(?:/|$)`, message });
  }
  return patterns;
}

/**
 * The rule entries for one pattern set. A block that needs `allowTypeImports` uses the
 * typescript-eslint twin and switches the built-in rule off (the two must not both run, or a type
 * import would be reported by the built-in one); every other block uses the built-in rule.
 *
 * @param {Pattern[]} patterns the complete set for the block.
 * @returns {Record<string, unknown>} rule entries for the block.
 */
function ruleEntries(patterns) {
  const needsTwin = patterns.some((p) => p.allowTypeImports);
  return {
    [BASE_RULE]: needsTwin ? 'off' : ['error', { patterns }],
    [TWIN_RULE]: needsTwin ? ['error', { patterns }] : 'off',
  };
}

/** The areas, general to specific: all code, then each workspace folder, then the zones inside them. */
const areas = [
  { label: 'this code', files: [ALL_CODE], sample: 'scripts/sample.mjs' },
  ...Object.values(data.workspaces).map((ws) => ({
    label: ws.folder,
    files: [`${ws.folder}/**`],
    sample: `${ws.folder}/src/sample.ts`,
  })),
  ...data.zones.map((zone) => ({ ...zone, label: zone.files[0] })),
];

/** Name used to derive a test-file sample next to a sample path. */
const testSample = (sample) => `${sample.slice(0, sample.lastIndexOf('/'))}/sample.test.ts`;

/**
 * The generated flat-config blocks. Non-test blocks come first; the test-file variants come after
 * them, so a test file in a zone gets the zone's set minus what test files may do (for example import
 * @helpdesk/testing).
 */
export const boundaryBlocks = [
  ...areas.map((area, index) => ({
    name: `helpdesk/boundaries: ${area.files.join(', ')}`,
    files: area.files,
    // The twin rule's plugin is registered once, in the block that matches every file.
    ...(index === 0 ? { plugins: { '@typescript-eslint': tseslint.plugin } } : {}),
    rules: ruleEntries(patternsAt(area, area.sample, false)),
  })),
  ...areas.map((area) => ({
    name: `helpdesk/boundaries (test files): ${area.files.join(', ')}`,
    files: area.files.flatMap((glob) => data.testFiles.map((testGlob) => [glob, testGlob])),
    rules: ruleEntries(patternsAt(area, testSample(area.sample), true)),
  })),
];
