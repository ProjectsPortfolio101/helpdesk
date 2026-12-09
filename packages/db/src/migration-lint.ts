// Migration lint (ARCH-01c, ADR 0002 "Migrations under forced RLS"): reads the TEXT of migration files
// numbered 0015 or later and refuses one that reads or changes existing tenant rows without the
// template (docs/architecture/templates/migration.md), or that does not start with the guard.
// It is a text check with known limits (DO blocks, called functions, triggers): the guard catches those.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TENANT_TABLES } from './tables.ts';

/** One problem in one migration file. `table` is `*` for a problem with the whole file. */
export interface MigrationProblem {
  readonly file: string;
  readonly table: string;
  readonly problem: string;
}

/** Migrations numbered below this ran only on empty or demo data and are exempt (locked by checksums). */
const FIRST_LINTED_NUMBER = 15;

const GUARD = /^set local row_security = off$/;
const TRANSACTION_CONTROL = /^(begin|start transaction|commit|end|rollback|abort)\b/;
const CREATE_TABLE =
  /^create (?:(?:global |local )?(?:temp|temporary) |unlogged )?table (?:if not exists )?(\w+)/;
const SWITCH = /^alter table (?:only )?(\w+) (no )?force row level security$/;
const TENANT_SET: ReadonlySet<string> = new Set(TENANT_TABLES);

/**
 * Reduces SQL to what the rules need: comments removed, single-quoted strings and `$tag$` bodies
 * blanked (so nothing inside them looks like a statement), double quotes dropped, `public.` dropped,
 * lower case. Statement boundaries (`;`) outside strings and bodies are kept.
 */
function normalise(sql: string): string {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const rest = sql.slice(i);
    const ch = sql[i] as string;
    if (rest.startsWith('--')) {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end;
    } else if (rest.startsWith('/*')) {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 2;
      out += ' ';
    } else if (ch === "'") {
      let j = i + 1;
      while (j < sql.length && !(sql[j] === "'" && sql[j + 1] !== "'")) j += sql[j] === "'" ? 2 : 1;
      out += "''";
      i = j + 1;
    } else if (ch === '"') {
      const end = sql.indexOf('"', i + 1);
      out += sql.slice(i + 1, end === -1 ? sql.length : end);
      i = end === -1 ? sql.length : end + 1;
    } else if (ch === '$') {
      const tag = /^\$(?:[A-Za-z_]\w*)?\$/.exec(rest)?.[0];
      const end = tag === undefined ? -1 : sql.indexOf(tag, i + tag.length);
      if (tag !== undefined && end !== -1) {
        out += '$$';
        i = end + tag.length;
      } else {
        out += ch;
        i += 1;
      }
    } else {
      out += ch;
      i += 1;
    }
  }
  return out.replace(/\bpublic\./gi, '').toLowerCase();
}

/** Top-level statements of a file, whitespace collapsed, empty ones dropped. */
function statementsOf(sql: string): string[] {
  return normalise(sql)
    .split(';')
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 0);
}

/** Names a statement reads or changes, by the rules of the template (section 2); callers filter to tenant tables. */
function tablesNeeded(statement: string): string[] {
  const found: string[] = [];
  if (statement.startsWith('alter table ')) {
    const target = /^alter table (?:only )?(?:if exists )?(\w+)/.exec(statement)?.[1];
    const references = [...statement.matchAll(/\breferences (\w+)/g)].map((m) => m[1] as string);
    if (
      target !== undefined &&
      (references.length > 0 || /\bvalidate constraint\b/.test(statement))
    ) {
      found.push(target, ...references);
    }
    return found;
  }
  const changes = /^(update|delete|merge|insert|with)\b/.test(statement);
  const isSelect =
    /^(select|with)\b/.test(statement) || /^create .*\btable \w+ as\b/.test(statement);
  if (!changes && !isSelect) return found;
  for (const m of statement.matchAll(/\b(?:update|delete from|merge into)\s+(?:only\s+)?(\w+)/g)) {
    found.push(m[1] as string);
  }
  if (/^insert\b/.test(statement) && /\bselect\b/.test(statement)) {
    const target = /^insert into (\w+)/.exec(statement)?.[1];
    if (target !== undefined) found.push(target);
  }
  // Every table directly after FROM, JOIN or USING, including each name of a comma list.
  const item = String.raw`(?:only\s+)?\w+(?:\s+(?:as\s+)?\w+)?`;
  const reads = new RegExp(String.raw`\b(?:from|join|using)\s+(${item}(?:\s*,\s*${item})*)`, 'g');
  for (const m of statement.matchAll(reads)) {
    for (const part of (m[1] as string).split(',')) {
      found.push(
        part
          .trim()
          .replace(/^only\s+/, '')
          .split(' ')[0] as string,
      );
    }
  }
  return found;
}

/** Lints one file's text; `file` is only used to label the problems. */
function lintFile(file: string, sql: string): MigrationProblem[] {
  const statements = statementsOf(sql);
  const report = (table: string, problem: string): MigrationProblem => ({ file, table, problem });

  if (statements[0] === undefined || !GUARD.test(statements[0])) {
    return [
      report(
        '*',
        'the first statement must be the guard "SET LOCAL row_security = off" (template: docs/architecture/templates/migration.md)',
      ),
    ];
  }

  const problems: MigrationProblem[] = [];
  const created = new Set<string>();
  for (const s of statements) {
    const name = CREATE_TABLE.exec(s)?.[1];
    if (name !== undefined) created.add(name);
  }
  // true = forced (a statement sees no rows), false = lifted by NO FORCE. Tables created here are empty.
  const forced = new Map<string, boolean>();
  for (const t of TENANT_SET) if (!created.has(t)) forced.set(t, true);

  statements.forEach((s, index) => {
    if (index > 0 && /\brow_security\b/.test(s)) {
      problems.push(report('*', 'only the first statement may name row_security (the guard)'));
    }
    if (TRANSACTION_CONTROL.test(s)) {
      problems.push(
        report(
          '*',
          'transaction control (BEGIN, COMMIT, ROLLBACK) is not allowed: migrate() owns the transaction',
        ),
      );
      return;
    }
    const sw = SWITCH.exec(s);
    if (sw !== null) {
      const table = sw[1] as string;
      if (forced.has(table)) forced.set(table, sw[2] === undefined);
      return;
    }
    for (const table of new Set(tablesNeeded(s))) {
      if (forced.get(table) === true) {
        problems.push(
          report(
            table,
            `statement reads or changes existing tenant rows while FORCE ROW LEVEL SECURITY is on: wrap it in the template block (NO FORCE before, FORCE after): "${s.slice(0, 60)}"`,
          ),
        );
      }
    }
  });

  for (const [table, isForced] of forced) {
    if (!isForced) {
      problems.push(
        report(
          table,
          'FORCE ROW LEVEL SECURITY is left off at the end of the file: add the FORCE line',
        ),
      );
    }
  }
  return problems;
}

/**
 * Lints every `NNNN_<slug>.sql` and `NNNN_<slug>.down.sql` in `dir` numbered 0015 or later.
 * Returns the problems (empty when clean), files in name order. Reads files only; needs no database.
 * Rules: the guard first, no transaction control, no statement on a forced existing tenant table, and
 * no table left unforced (docs/architecture/templates/migration.md).
 */
export function lintMigrations(dir: string): MigrationProblem[] {
  const names = readdirSync(dir)
    .filter((n) => /^\d{4}_.+\.sql$/.test(n) && Number(n.slice(0, 4)) >= FIRST_LINTED_NUMBER)
    .sort();
  return names.flatMap((n) => lintFile(join(dir, n), readFileSync(join(dir, n), 'utf8')));
}
