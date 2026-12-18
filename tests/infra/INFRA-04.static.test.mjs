// INFRA-04 checkable rule (@unit): migrate() has no switch. No argument, option or environment variable
// makes it accept a superuser or BYPASSRLS login, so packages/db/src/migrate*.ts reads no `process.env`
// key except MIGRATION_DATABASE_URL (architect answer C1). Reads source text only; needs no Docker.
// Run: node --test tests/infra/INFRA-04.static.test.mjs (wired into `pnpm test:infra-static`).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, test } from 'node:test';

const DB_SRC = resolve(import.meta.dirname, '..', '..', 'packages', 'db', 'src');
/** The one environment variable the migration runner may read. */
const ALLOWED = new Set(['MIGRATION_DATABASE_URL']);

/** Removes line and block comments, so a comment that names a variable is not counted as a read. */
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

/**
 * What a source text reads from the environment: the named keys, and whether it uses the whole
 * environment object in a way that hides the key (spread, destructuring, bare reference, dynamic key).
 */
export function environmentReads(source) {
  const code = stripComments(source);
  const keys = new Set();
  const named = /process\.env(?:\.([A-Za-z_]\w*)|\[\s*(['"`])([^'"`]+)\2\s*\])/g;
  for (const m of code.matchAll(named)) keys.add(m[1] ?? m[3]);
  const total = (code.match(/process\.env\b/g) ?? []).length;
  const namedCount = [...code.matchAll(named)].length;
  const loadsEnvFile = /loadEnvFile|dotenv/.test(code);
  return { keys, hidden: total > namedCount || loadsEnvFile };
}

/** Source files of the runner: packages/db/src/migrate*.ts, without the tests that exercise it. */
function runnerFiles() {
  return readdirSync(DB_SRC)
    .filter((f) => /^migrate.*\.ts$/.test(f) && !/\.test\.ts$/.test(f))
    .sort();
}

describe('@INFRA-04 @unit the scanner itself can fail (so the checks below mean something)', () => {
  test('@INFRA-04 it sees dot access, bracket access, and hides nothing it can name', () => {
    assert.deepEqual([...environmentReads('const a = process.env.FOO;').keys], ['FOO']);
    assert.deepEqual([...environmentReads(`const a = process.env['BAR'];`).keys], ['BAR']);
    assert.equal(environmentReads('// process.env.FOO is a comment').keys.size, 0);
  });

  test('@INFRA-04 it flags a spread, a destructuring, a dynamic key and an env file', () => {
    for (const source of [
      'const e = { ...process.env };',
      'const { ALLOW } = process.env;',
      'const k = process.env[name];',
      'process.loadEnvFile(".env");',
    ]) {
      assert.equal(environmentReads(source).hidden, true, source);
    }
  });
});

describe('@INFRA-04 @unit migrate() has no switch', () => {
  test('@INFRA-04 packages/db/src/migrate*.ts reads no process.env key except MIGRATION_DATABASE_URL', () => {
    const files = runnerFiles();
    // Positive case first: the runner and its command line are there to be checked.
    assert.ok(files.includes('migrate.ts'), `no migrate.ts among ${files.join(', ')}`);
    assert.ok(files.includes('migrate.cli.ts'), `no migrate.cli.ts among ${files.join(', ')}`);

    for (const file of files) {
      const { keys, hidden } = environmentReads(readFileSync(resolve(DB_SRC, file), 'utf8'));
      const extra = [...keys].filter((k) => !ALLOWED.has(k));
      assert.deepEqual(extra, [], `${file} reads environment key(s) ${extra.join(', ')}`);
      assert.equal(hidden, false, `${file} uses the whole environment or an env file`);
    }
    // The command line must really read the one allowed key, or `pnpm db:migrate` could not work.
    const cli = environmentReads(readFileSync(resolve(DB_SRC, 'migrate.cli.ts'), 'utf8'));
    assert.deepEqual([...cli.keys], ['MIGRATION_DATABASE_URL']);
  });

  test('@INFRA-04 migrate() takes one argument, the connection string: no option or flag', () => {
    const source = stripComments(readFileSync(resolve(DB_SRC, 'migrate.ts'), 'utf8'));
    const signature = /export\s+(?:async\s+)?function\s+migrate\s*\(([^)]*)\)/.exec(source);
    assert.ok(signature, 'migrate.ts exports no function migrate()');
    const parameters = signature[1].split(',').filter((p) => p.trim() !== '');
    assert.equal(
      parameters.length,
      1,
      `migrate(${signature[1].trim()}) has more than one parameter`,
    );
  });
});
