// INFRA-21 static tests (@unit, @security): the "Checkable rules" about files rather than behaviour
// (docs/stories/INFRA-21.md, decision D45): scripts/worktree-bootstrap.mjs imports only Node built-ins, only
// ever creates links, starts with a header that says it is a stop-gap, and runs inside `pnpm verify` through the
// root `test:infra-static` script. Reads files only; the checkers are themselves tried on a bad and a good
// sample first, so a checker that can never fail would fail here.
// Run: node --test tests/infra/INFRA-21.static.test.mjs
import { existsSync, readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ROOT } from './lib/infra-03.mjs';

const SCRIPT = join(ROOT, 'scripts', 'worktree-bootstrap.mjs');
const PACKAGE_JSON = join(ROOT, 'package.json');

/** The script's source, or a plain failure when INFRA-21 is not built yet. */
function scriptSource() {
  assert.ok(
    existsSync(SCRIPT),
    'scripts/worktree-bootstrap.mjs does not exist: INFRA-21 is not built yet',
  );
  return readFileSync(SCRIPT, 'utf8');
}

/**
 * Source text with `//` and block comments blanked out, so a word that only appears in a comment (the header
 * may say "never calls rmSync") is not counted as code. String and template literals are kept as they are:
 * a "--force" option lives in a string. A small state machine, not a parser: it does not know regex literals.
 *
 * @param {string} source JavaScript source text.
 * @returns {string} the source with every comment replaced by spaces (line feeds kept).
 */
function withoutComments(source) {
  let out = '';
  let i = 0;
  let quote = null;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\') {
        out += next ?? '';
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
    } else if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') i += 1;
    } else if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? source.length : end + 2;
      out += source.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else {
      if (ch === '"' || ch === "'" || ch === '`') quote = ch;
      out += ch;
      i += 1;
    }
  }
  return out;
}

/**
 * Module specifiers a source loads: `import ... from 'x'`, `import 'x'`, `export ... from 'x'`,
 * `import('x')` and `require('x')`. Comments are ignored.
 *
 * @param {string} source JavaScript source text.
 * @returns {string[]} the specifiers, in order of appearance.
 */
function importSpecifiers(source) {
  const code = withoutComments(source);
  const found = [];
  const patterns = [
    /\b(?:import|export)\s+(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of code.matchAll(pattern)) found.push([match.index, match[1]]);
  }
  return found.sort((a, b) => a[0] - b[0]).map(([, specifier]) => specifier);
}

/** Whether a specifier names a Node built-in module (`node:fs` or `fs`), not a package or a relative file. */
const isBuiltin = (specifier) =>
  specifier.startsWith('node:') || builtinModules.includes(specifier.replace(/\/.*$/, ''));

/**
 * The header comment: the leading run of `//` lines (after an optional `#!` line), or a leading block comment.
 *
 * @param {string} source JavaScript source text.
 * @returns {string} the comment text without the comment markers; empty when the file starts with code.
 */
function headerComment(source) {
  const lines = source.replace(/^#![^\n]*\n/, '').split('\n');
  if (lines[0]?.trimStart().startsWith('/*')) {
    const end = source.indexOf('*/');
    return end === -1 ? '' : source.slice(source.indexOf('/*') + 2, end);
  }
  const header = [];
  for (const line of lines) {
    if (!line.trimStart().startsWith('//')) break;
    header.push(line.trimStart().slice(2));
  }
  return header.join('\n');
}

/**
 * The write calls the script may not make. The first five are the story's own list; the rest are the other
 * ways Node can change a file, because the story says `symlinkSync` is the only write the script makes itself.
 */
const FORBIDDEN_CALLS = [
  'rmSync',
  'unlinkSync',
  'renameSync',
  'writeFileSync',
  'cpSync',
  'mkdirSync',
  'mkdtempSync',
  'appendFileSync',
  'copyFileSync',
  'rmdirSync',
  'truncateSync',
  'linkSync',
  'chmodSync',
  'chownSync',
  'utimesSync',
  'createWriteStream',
];

/**
 * Names from FORBIDDEN_CALLS (and a promise-based `fs`, which would bring asynchronous writes) found in the
 * code of `source`, plus "force" in any spelling.
 *
 * @param {string} source JavaScript source text.
 * @returns {string[]} what was found, empty when the source is clean.
 */
function forbiddenFindings(source) {
  const code = withoutComments(source);
  const found = FORBIDDEN_CALLS.filter((name) => new RegExp(`\\b${name}\\b`).test(code));
  if (/force/i.test(code)) found.push('force');
  if (/\bfs\/promises\b|\bpromises\b/.test(code)) found.push('fs promises');
  return found;
}

// ---------------------------------------------------------------------------------------------------

describe('@INFRA-21 The script uses only Node built-in modules and adds no dependency (@unit)', () => {
  test('@INFRA-21 The script uses only Node built-in modules and adds no dependency', () => {
    // The checker first: a package, a relative file, a comment and a dynamic import must each be told apart.
    const sample = [
      "// import fake from 'in-a-comment';",
      "import { readFileSync } from 'node:fs';",
      "import path from 'path';",
      "import chalk from 'chalk';",
      "import { helper } from './helper.mjs';",
      "const lazy = await import('left-pad');",
      "const old = require('node:os');",
    ].join('\n');
    const specifiers = importSpecifiers(sample);
    assert.deepEqual(specifiers, [
      'node:fs',
      'path',
      'chalk',
      './helper.mjs',
      'left-pad',
      'node:os',
    ]);
    assert.deepEqual(
      specifiers.filter((s) => !isBuiltin(s)),
      ['chalk', './helper.mjs', 'left-pad'],
    );

    const imports = importSpecifiers(scriptSource());
    assert.ok(
      imports.length > 0,
      'the script imports nothing, so the check would pass for any file',
    );
    const outside = imports.filter((specifier) => !isBuiltin(specifier));
    assert.deepEqual(outside, [], `not a Node built-in module: ${outside.join(', ')}`);

    // Root package.json: nothing is listed as a runtime dependency (the script needs none), and the
    // development dependencies are only ones the root already had when INFRA-21 was written. A new story
    // that legitimately adds a root development dependency extends this list in its own PR.
    const manifest = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8'));
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      assert.deepEqual(
        Object.keys(manifest[field] ?? {}),
        [],
        `package.json has entries in "${field}"`,
      );
    }
    const knownDevDependencies = [
      '@helpdesk/eslint-config',
      '@types/node',
      'eslint',
      'lefthook',
      'lint-staged',
      'oxlint',
      'oxlint-tsgolint',
      'prettier',
      'turbo',
      'typescript',
      'vitest',
    ];
    const added = Object.keys(manifest.devDependencies ?? {}).filter(
      (name) => !knownDevDependencies.includes(name),
    );
    assert.deepEqual(added, [], `package.json gained devDependencies: ${added.join(', ')}`);
  });
});

describe('@INFRA-21 The script only ever creates links (@unit @security)', () => {
  test('@INFRA-21 The script only ever creates links', () => {
    // The checker first: a call in code is found, the same word in a comment is not, "--force" is found.
    assert.deepEqual(forbiddenFindings('fs.rmSync(p, { recursive: true });'), ['rmSync']);
    assert.deepEqual(
      forbiddenFindings("// never rmSync\nsymlinkSync(a, b);\nconst s = 'rmSync';"),
      ['rmSync'],
    );
    assert.deepEqual(forbiddenFindings('// never rmSync\n/* force */ symlinkSync(a, b);'), []);
    assert.deepEqual(forbiddenFindings("if (args.includes('--force')) {}"), ['force']);

    const source = scriptSource();
    const findings = forbiddenFindings(source);
    assert.deepEqual(findings, [], `the script uses: ${findings.join(', ')}`);
    assert.match(withoutComments(source), /\bsymlinkSync\b/, 'the script never calls symlinkSync');
  });
});

describe('@INFRA-21 The script header says what it is for and that it is a stop-gap (@unit)', () => {
  test('@INFRA-21 The script header says what it is for and that it is a stop-gap', () => {
    // The checker first: code before the comment means there is no header.
    assert.equal(headerComment('const a = 1;\n// INFRA-21 D45\n'), '');
    assert.match(
      headerComment('#!/usr/bin/env node\n// INFRA-21 header\n// second\nconst a = 1;'),
      /second/,
    );

    const header = headerComment(scriptSource());
    assert.notEqual(header.trim(), '', 'the script does not start with a header comment');
    assert.match(header, /worktree/i, 'the header does not say what the script is for (worktree)');
    assert.match(header, /\blinks?\b/i, 'the header does not say what the script is for (links)');
    assert.match(header, /INFRA-21/, 'the header does not name INFRA-21');
    assert.match(header, /\bD45\b/, 'the header does not name decision D45');
    assert.match(header, /delet/i, 'the header does not say the script is to be deleted');
    assert.match(
      header,
      /Claude Code/,
      'the header does not name Claude Code as the reason for deleting it',
    );
    assert.match(
      header,
      /\bcop(y|ies)\b/i,
      'the header does not tie the deletion to Claude Code copying links',
    );
  });
});

describe('@INFRA-21 The new tests run inside pnpm verify through test:infra-static (@unit)', () => {
  test('@INFRA-21 The test:infra-static script runs the INFRA-21 test files', () => {
    const script = JSON.parse(readFileSync(PACKAGE_JSON, 'utf8')).scripts['test:infra-static'];
    assert.equal(typeof script, 'string', 'package.json has no test:infra-static script');
    const covers = (file) =>
      script.includes(file) || script.includes('tests/infra/INFRA-21.*.test.mjs');
    for (const file of [
      'tests/infra/INFRA-21.bootstrap.test.mjs',
      'tests/infra/INFRA-21.static.test.mjs',
    ]) {
      assert.ok(covers(file), `test:infra-static does not run ${file}`);
    }
  });
});
