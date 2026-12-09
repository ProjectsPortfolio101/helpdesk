// Migration lint (ARCH-01c, ADR 0002 "Migrations under forced RLS"): reads the TEXT of every migration
// file except the 14 frozen ones and refuses one that reads or changes existing tenant rows without the
// template (docs/architecture/templates/migration.md), or that does not start with the guard.
// It is a text check with known limits (DO blocks, called functions, triggers): the guard catches those.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GLOBAL_TABLES, TENANT_TABLES } from './tables.ts';

/** One problem in one migration file. `table` is `*` for a problem with the whole file. */
export interface MigrationProblem {
  readonly file: string;
  readonly table: string;
  readonly problem: string;
}

/**
 * The 14 migrations that existed before the lint (up and down files). They ran only on empty or demo
 * data and are locked by checksums, so they are exempt. THIS LIST MUST NEVER GROW: a new migration is
 * linted whatever its number (a number test would exempt `0000_x` or `0007_extra`).
 */
const EXEMPT_STEMS = [
  '0001_roles-and-extensions',
  '0002_tenancy',
  '0003_identity',
  '0004_tickets',
  '0005_chat',
  '0006_rules',
  '0007_sla',
  '0008_kb',
  '0009_integrations',
  '0010_email',
  '0011_ai',
  '0012_ticket-events',
  '0013_outbox',
  '0014_audit',
];
const EXEMPT_FILES: ReadonlySet<string> = new Set(
  EXEMPT_STEMS.flatMap((stem) => [`${stem}.sql`, `${stem}.down.sql`]),
);

const GUARD = /^set local row_security = off$/;
const TRANSACTION_CONTROL = /^(begin|start transaction|commit|end|rollback|abort)\b/;
const CREATE_PREFIX = String.raw`create (?:(?:global |local )?(?:temp|temporary) |unlogged )?table (?:if not exists )?`;
const CREATE_TABLE = new RegExp(`^${CREATE_PREFIX}(\\w+)`);
const CREATE_TABLE_AS = new RegExp(`^${CREATE_PREFIX}\\w+ (?:[^;]* )?as\\b`);
const CREATE_MATVIEW = /^create materialized view (?:if not exists )?\w+/;
const ALTER_TABLE = /^alter table (?:only )?(?:if exists )?(?:only )?(\w+)\s*(.*)$/;
/** Words that can follow a table name and so are never an alias. */
const RESERVED =
  'using|join|on|where|set|from|inner|left|right|full|cross|natural|outer|lateral|group|order|having|limit|offset|fetch|union|intersect|except|returning|window|for|values|select|when|then|and|or|with|as|into|tablesample';
const TENANT_SET: ReadonlySet<string> = new Set(TENANT_TABLES);
const GLOBAL_SET: ReadonlySet<string> = new Set(GLOBAL_TABLES.map((t) => t.name));

/** One top-level statement in two forms: `clean` for the rules, `raw` for the row_security check. */
interface Statement {
  /** Strings and `$tag$` bodies blanked, comments removed, quotes and `public.` dropped, lower case, spaces collapsed. */
  readonly clean: string;
  /** Only comments removed (and quotes/`public.` dropped, lower case): strings and bodies stay, so `set_config('row_security', ...)` is visible. */
  readonly raw: string;
  /** Lower-case names that were written in double quotes; `"group"` is a table, a bare `group` is a keyword. */
  readonly quoted: ReadonlySet<string>;
}

const tidy = (text: string): string =>
  text
    .replace(/\bpublic\./gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/**
 * Splits SQL into top-level statements (at `;` outside strings and bodies). Comments are removed;
 * single-quoted strings (including `E'..'` with backslash escapes) and `$tag$` bodies are blanked in
 * `clean` and kept in `raw`; double quotes are dropped. Empty statements are dropped.
 */
function parse(sql: string): Statement[] {
  const result: Statement[] = [];
  let clean = '';
  let raw = '';
  let quoted = new Set<string>();
  const flush = (): void => {
    const c = tidy(clean);
    if (c.length > 0) result.push({ clean: c, raw: tidy(raw), quoted });
    clean = '';
    raw = '';
    quoted = new Set<string>();
  };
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
      clean += ' ';
      raw += ' ';
    } else if (ch === "'") {
      // E'..' (not the tail of a longer word) treats backslash as an escape; a plain string does not.
      const escapes = /(?:^|\W)e$/i.test(sql.slice(Math.max(0, i - 2), i));
      if (escapes) {
        clean = clean.slice(0, -1);
        raw = raw.slice(0, -1);
      }
      let j = i + 1;
      while (j < sql.length) {
        if (escapes && sql[j] === '\\') j += 2;
        else if (sql[j] === "'") {
          if (sql[j + 1] === "'") j += 2;
          else break;
        } else j += 1;
      }
      clean += "''";
      raw += sql.slice(i, j + 1);
      i = j + 1;
    } else if (ch === '"') {
      const end = sql.indexOf('"', i + 1);
      const name = sql.slice(i + 1, end === -1 ? sql.length : end);
      clean += name;
      raw += name;
      quoted.add(name.toLowerCase());
      i = end === -1 ? sql.length : end + 1;
    } else if (ch === '$') {
      const tag = /^\$(?:[A-Za-z_]\w*)?\$/.exec(rest)?.[0];
      const end = tag === undefined ? -1 : sql.indexOf(tag, i + tag.length);
      if (tag !== undefined && end !== -1) {
        clean += '$$';
        raw += sql.slice(i, end + tag.length);
        i = end + tag.length;
      } else {
        clean += ch;
        raw += ch;
        i += 1;
      }
    } else if (ch === ';') {
      flush();
      i += 1;
    } else {
      clean += ch;
      raw += ch;
      i += 1;
    }
  }
  flush();
  return result;
}

/** Splits an ALTER TABLE action list at commas outside parentheses. */
function splitActions(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += ch;
  }
  parts.push(current.trim());
  return parts;
}

/** True for CREATE TABLE ... AS, CREATE MATERIALIZED VIEW and SELECT ... INTO: they copy rows into an object without RLS. */
function isCopy(statement: string): boolean {
  if (CREATE_MATVIEW.test(statement)) return true;
  if (/^select\b/.test(statement) && /\binto\s+(?!strict\b)\w+/.test(statement)) return true;
  // INSERT ... SELECT into a table with no tenant policy (for example one created in this file) is a copy too.
  if (/^insert\b/.test(statement) && /\bselect\b/.test(statement)) {
    const target = /^insert into (\w+)/.exec(statement)?.[1];
    if (target !== undefined && !TENANT_SET.has(target)) return true;
  }
  if (!CREATE_TABLE.test(statement)) return false;
  // Drop parenthesised groups so a column's "generated always as (...)" is not mistaken for AS SELECT.
  let flat = statement;
  for (let prev = ''; prev !== flat;) {
    prev = flat;
    flat = flat.replace(/\([^()]*\)/g, ' ');
  }
  return CREATE_TABLE_AS.test(flat.replace(/\s+/g, ' '));
}

/** Names a statement reads or changes, by the rules of the template (section 2); callers filter to tenant tables. */
function tablesNeeded(statement: string, quoted: ReadonlySet<string>): string[] {
  const found: string[] = [];
  if (statement.startsWith('alter table ')) {
    const target = ALTER_TABLE.exec(statement)?.[1];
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
  const copy = isCopy(statement);
  const isSelect = /^(select|with)\b/.test(statement) || copy;
  if (!changes && !isSelect) return found;
  for (const m of statement.matchAll(/\b(?:update|delete from|merge into)\s+(?:only\s+)?(\w+)/g)) {
    found.push(m[1] as string);
  }
  if (/^insert\b/.test(statement) && /\bselect\b/.test(statement)) {
    const target = /^insert into (\w+)/.exec(statement)?.[1];
    if (target !== undefined) found.push(target);
  }
  found.push(...readTables(statement));
  // A copy must not depend on where the tenant table sits in FROM: take every one named anywhere.
  if (copy) found.push(...tenantTablesNamed(statement, quoted));
  return found;
}

/**
 * Every table directly after FROM, JOIN or USING, including each name of a comma list and any
 * inside a CTE body. An alias is optional and never a reserved word, so `DELETE FROM a USING b` and
 * `a JOIN b ON ..` both see b.
 */
function readTables(statement: string): string[] {
  const found: string[] = [];
  const alias = String.raw`(?:as\s+)?(?!(?:${RESERVED})\b)\w+`;
  const item = String.raw`(?:only\s+)?\w+(?:\s+${alias})?`;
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

/** Reserved words that are also tenant table names: a real table of that name is always written quoted. */
const KEYWORD_TABLES: ReadonlySet<string> = new Set(['group', 'user']);

/**
 * Every tenant table named anywhere in one statement, found as whole words so a table after a subquery,
 * a function call or inside a bracketed join cannot hide. `group` and `user` count only when the source
 * quoted them or they directly follow from, join, using, into or update (otherwise they are the GROUP BY
 * and USER keywords). Can over-report (a column with a tenant table's name); that is the safe side.
 */
function tenantTablesNamed(statement: string, quoted: ReadonlySet<string>): string[] {
  const words = new Set(statement.match(/\w+/g) ?? []);
  return [...TENANT_SET].filter((t) => {
    if (!words.has(t)) return false;
    if (!KEYWORD_TABLES.has(t) || quoted.has(t)) return true;
    return new RegExp(String.raw`\b(?:from|join|using|into|update)\s+${t}\b`).test(statement);
  });
}

/**
 * The general copy rule (security findings M1, L5): a statement of any first word that writes to a table
 * with no tenant policy (a GLOBAL_TABLES entry, or a table made by any CREATE TABLE in this file, before
 * or after the statement) and names a
 * tenant table anywhere in its text, CTE bodies included. A write is the target of INSERT INTO, UPDATE
 * or MERGE INTO. The tenant tables come from tenantTablesNamed (same search as the copy statements).
 * Returns the tenant tables named; empty when the statement is not such a copy.
 */
function copiedTenantTables(
  statement: string,
  created: ReadonlySet<string>,
  quoted: ReadonlySet<string>,
): string[] {
  const writesOut = [
    ...statement.matchAll(/\b(?:insert into|update|merge into)\s+(?:only\s+)?(\w+)/g),
  ].some((m) => GLOBAL_SET.has(m[1] as string) || created.has(m[1] as string));
  if (!writesOut) return [];
  return tenantTablesNamed(statement, quoted);
}

/**
 * Tables named by a NO FORCE or DISABLE ROW LEVEL SECURITY that sits inside a string or a `$tag$` body
 * (DO block, function, EXECUTE '...') of one statement: the phrase is in `raw` more often than in
 * `clean`, where strings and bodies are blanked. The template needs top-level statements, which the
 * lint tracks; one in a body is invisible to that tracking, so it is refused outright (finding L6).
 * Returns the table names (`*` when none can be read); empty when there is no such phrase.
 */
function hiddenRowSecurityOff(clean: string, raw: string): string[] {
  const off = /\b(?:no force|disable) row level security\b/g;
  if ((raw.match(off)?.length ?? 0) <= (clean.match(off)?.length ?? 0)) return [];
  const tables = [
    ...raw.matchAll(
      /\balter table (?:only )?(?:if exists )?(?:only )?(\w+)\s[^;]*?\b(?:no force|disable) row level security\b/g,
    ),
  ].map((m) => m[1] as string);
  return tables.length > 0 ? [...new Set(tables)] : ['*'];
}

/** Lints one file's text; `file` is only used to label the problems. */
function lintFile(file: string, sql: string): MigrationProblem[] {
  const statements = parse(sql);
  const report = (table: string, problem: string): MigrationProblem => ({ file, table, problem });

  if (statements[0] === undefined || !GUARD.test(statements[0].clean)) {
    return [
      report(
        '*',
        'the first statement must be the guard "SET LOCAL row_security = off" (template: docs/architecture/templates/migration.md)',
      ),
    ];
  }

  const problems: MigrationProblem[] = [];
  const created = new Set<string>();
  for (const { clean } of statements) {
    const name = CREATE_TABLE.exec(clean)?.[1];
    if (name !== undefined) created.add(name);
  }
  // true = protected (forced: a statement sees no rows), false = lifted by NO FORCE or DISABLE.
  // Tables created in this file are empty and not tracked.
  const forced = new Map<string, boolean>();
  // After DISABLE, row security is back only once ENABLE and FORCE have both run (either order):
  // FORCE alone does not turn it on. Tracks which of the two has run since the DISABLE.
  const disabled = new Map<string, { enable: boolean; force: boolean }>();
  for (const t of TENANT_SET) if (!created.has(t)) forced.set(t, true);

  statements.forEach(({ clean: s, raw, quoted }, index) => {
    // Checked on the text with strings kept: set_config('row_security', ...) lifts the guard too.
    if (index > 0 && /\brow_security\b/.test(raw)) {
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
    for (const table of hiddenRowSecurityOff(s, raw)) {
      problems.push(
        report(
          table,
          'row level security switched off inside a DO block or function body: the template must be top-level statements',
        ),
      );
    }
    const copy = isCopy(s);
    const general = new Set(copiedTenantTables(s, created, quoted));
    for (const table of new Set([...tablesNeeded(s, quoted), ...general])) {
      if (!forced.has(table)) continue;
      if (copy || general.has(table)) {
        // Reported inside the template too: the copy is a table or view with no tenant policy.
        problems.push(
          report(
            table,
            `copy of tenant rows into an unprotected object (a table or view with no tenant RLS: CREATE TABLE AS, MATERIALIZED VIEW, SELECT INTO, or a write to a table with no tenant policy): "${s.slice(0, 60)}"`,
          ),
        );
      } else if (forced.get(table) === true) {
        problems.push(
          report(
            table,
            `statement reads or changes existing tenant rows while FORCE ROW LEVEL SECURITY is on: wrap it in the template block (NO FORCE before, FORCE after): "${s.slice(0, 60)}"`,
          ),
        );
      }
    }
    const alter = ALTER_TABLE.exec(s);
    const target = alter?.[1];
    if (alter !== null && target !== undefined && forced.has(target)) {
      for (const action of splitActions(alter[2] as string)) {
        const pending = disabled.get(target);
        if (action === 'disable row level security') {
          forced.set(target, false);
          disabled.set(target, { enable: false, force: false });
        } else if (action === 'enable row level security' && pending !== undefined) {
          pending.enable = true;
        } else if (action === 'force row level security') {
          if (pending === undefined) forced.set(target, true);
          else pending.force = true;
        } else if (action === 'no force row level security') {
          forced.set(target, false);
          if (pending !== undefined) pending.force = false;
        }
        const now = disabled.get(target);
        if (now?.enable === true && now.force) {
          disabled.delete(target);
          forced.set(target, true);
        }
      }
    }
  });

  for (const [table, isForced] of forced) {
    const pending = disabled.get(table);
    if (!isForced && pending?.force === true && !pending.enable) {
      problems.push(
        report(
          table,
          'FORCE after DISABLE leaves row security off: run ENABLE ROW LEVEL SECURITY too',
        ),
      );
    } else if (!isForced) {
      problems.push(
        report(
          table,
          'FORCE ROW LEVEL SECURITY is left off (NO FORCE or DISABLE ROW LEVEL SECURITY) at the end of the file: add the FORCE line',
        ),
      );
    }
  }
  return problems;
}

/**
 * Lints every `NNNN_<slug>.sql` and `NNNN_<slug>.down.sql` in `dir` except the 14 frozen existing
 * migrations (EXEMPT_FILES). Returns the problems (empty when clean), files in name order. Reads files
 * only; needs no database. Rules: the guard first, no transaction control, no later mention of
 * row_security, no statement on a forced existing tenant table, no copy of tenant rows into an object
 * without RLS, and no table left unforced (docs/architecture/templates/migration.md).
 */
export function lintMigrations(dir: string): MigrationProblem[] {
  const names = readdirSync(dir)
    .filter((n) => /^\d{4}_.+\.sql$/.test(n) && !EXEMPT_FILES.has(n))
    .sort();
  return names.flatMap((n) => lintFile(join(dir, n), readFileSync(join(dir, n), 'utf8')));
}
