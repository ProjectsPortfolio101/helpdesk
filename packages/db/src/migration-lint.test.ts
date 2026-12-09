// ARCH-01c: the migration lint reads migration files (text) and refuses a new migration that changes
// existing tenant data without the template, or leaves forced RLS off (ADR 0002, "Migrations under
// forced RLS"). Fixtures: one directory per example under __fixtures__/migrations/lint/.
import { fileURLToPath } from 'node:url';
import { describe, expect, test } from 'vitest';
import { lintMigrations } from '#src/migration-lint';

/** Shape of a reported problem (story Interfaces: MigrationProblem). */
type Problem = { file: string; table: string; problem: string };

const lintDir = (name: string): string =>
  fileURLToPath(new URL(`./__fixtures__/migrations/lint/${name}/`, import.meta.url));

describe('@ARCH-01c The migration lint refuses a change that skips the template', () => {
  // [statement in the scenario outline, fixture directory, migration file, tenant table it must name]
  const examples = [
    ['an added foreign key', 'added-foreign-key', '0015_add-foreign-key.sql', 'ai_call_log'],
    [
      'a validated constraint',
      'validated-constraint',
      '0015_validate-constraint.sql',
      'webhook_delivery',
    ],
    ['an update', 'update', '0015_backfill-locale.sql', 'ticket'],
    ['a delete', 'delete', '0015_purge-feedback.sql', 'kb_feedback'],
    ['an insert from a select', 'insert-select', '0015_copy-ccs.sql', 'ticket_cc'],
    // Beyond the outline: NOT VALID still needs the template; `public.` and quotes do not hide a table.
    ['a NOT VALID foreign key', 'not-valid-foreign-key', '0015_not-valid-fk.sql', 'ticket_cc'],
  ] as const;

  test.each(examples)(
    '@ARCH-01c reports the file and the table for %s',
    (_statement, directory, file, table) => {
      const problems = lintMigrations(lintDir(directory));
      expect(problems.length).toBeGreaterThan(0);
      const match = problems.find((p: Problem) => p.file.endsWith(file) && p.table === table);
      expect(match, `no problem for ${file} / ${table}: ${JSON.stringify(problems)}`).toBeDefined();
      expect(match?.problem.length).toBeGreaterThan(0);
      // Nothing is reported for any other file of the directory.
      expect(problems.every((p: Problem) => p.file.endsWith(file))).toBe(true);
    },
  );

  test('@ARCH-01c accepts a migration written from the template', () => {
    expect(lintMigrations(lintDir('template-ok'))).toEqual([]);
  });

  test('@ARCH-01c lints down files too: a down that changes data without the template is reported', () => {
    const problems = lintMigrations(lintDir('down-skips-template'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_add-note.down.sql') && p.table === 'ticket',
    );
    expect(match, `no problem for the down file: ${JSON.stringify(problems)}`).toBeDefined();
    // The schema-only up file of the same migration is fine.
    expect(problems.some((p: Problem) => p.file.endsWith('0015_add-note.sql'))).toBe(false);
  });

  test('@ARCH-01c accepts the template written with public. and double quotes', () => {
    expect(lintMigrations(lintDir('template-ok-quoted'))).toEqual([]);
  });

  test('@ARCH-01c exempts a table created in the same file (it is empty)', () => {
    expect(lintMigrations(lintDir('exempt-new-table'))).toEqual([]);
  });

  test('@ARCH-01c ignores statements inside a dollar-quoted function body', () => {
    expect(lintMigrations(lintDir('exempt-dollar-quoted'))).toEqual([]);
  });

  test('@ARCH-01c exempts the 14 existing migrations by name (0004_tickets here)', () => {
    expect(lintMigrations(lintDir('exempt-old-number'))).toEqual([]);
  });

  test('@ARCH-01c passes on every real migration in packages/db/migrations', () => {
    const real = fileURLToPath(new URL('../migrations/', import.meta.url));
    expect(lintMigrations(real)).toEqual([]);
  });
});

describe('@ARCH-01c The migration lint refuses a migration that leaves RLS unforced', () => {
  test('@ARCH-01c reports the file and the table when FORCE is turned off and never back on', () => {
    const problems = lintMigrations(lintDir('rls-unforced'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_unforce-ticket.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/force/i);
  });
});

describe('@ARCH-01c The migration lint refuses a new migration that does not start with the guard', () => {
  test('@ARCH-01c reports the file with table * when an up file does not start with the guard', () => {
    const problems = lintMigrations(lintDir('missing-guard'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_no-guard.sql') && p.table === '*',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/guard|row_security/i);
    // A file-level problem only: the ALTER TABLE ... ADD COLUMN needs no template block.
    expect(problems.every((p: Problem) => p.table === '*')).toBe(true);
  });

  test('@ARCH-01c reports a down file that does not start with the guard, and not its up file', () => {
    const problems = lintMigrations(lintDir('missing-guard-down'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_add-note.down.sql') && p.table === '*',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(problems.some((p: Problem) => p.file.endsWith('0015_add-note.sql'))).toBe(false);
  });
});

// Extra rules from the lint spec (PR #164, "Lint spec for backend-dev"), under the checkable rule
// "The migration lint follows the spec".
describe('@ARCH-01c Migration lint spec: statements the first design missed', () => {
  test('@ARCH-01c reports a WITH-led UPDATE of an existing tenant table without the block', () => {
    const problems = lintMigrations(lintDir('with-update'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_with-update.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(problems.every((p: Problem) => p.table === 'ticket')).toBe(true);
  });

  test('@ARCH-01c reports NO FORCE, FORCE, UPDATE, FORCE: the table is forced when the UPDATE runs', () => {
    const problems = lintMigrations(lintDir('force-cycle'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_force-cycle.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    // It ends forced, so the only problem is the UPDATE, not an unforced table.
    expect(problems.every((p: Problem) => p.table === 'ticket')).toBe(true);
  });

  test('@ARCH-01c reports a top-level BEGIN and COMMIT with table *', () => {
    const problems = lintMigrations(lintDir('transaction-control'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_commit.sql') && p.table === '*',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/transaction|begin|commit/i);
    expect(problems.every((p: Problem) => p.table === '*')).toBe(true);
  });

  test('@ARCH-01c reports a later statement that names row_security with table *', () => {
    const problems = lintMigrations(lintDir('second-row-security'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_guard-again.sql') && p.table === '*',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/row_security/i);
    // The first statement is the guard, so it is the later one that is reported.
    expect(problems.every((p: Problem) => p.table === '*')).toBe(true);
  });
});

// Fix round 1 (code review PR #164 comment 7566058078, security review comment 7566139948).
// Each test has its own fixture directory; every fixture starts with the guard unless the missing
// guard is the point, so each fails for one reason only.
describe('@ARCH-01c The migration lint follows the spec: tables after an unaliased table', () => {
  test('@ARCH-01c DELETE ... USING reports the second table as well as the first', () => {
    const problems = lintMigrations(lintDir('unaliased-using'));
    const tables = problems.map((p: Problem) => p.table).sort();
    expect(tables, JSON.stringify(problems)).toEqual(['ticket', 'ticket_event']);
    expect(problems.every((p: Problem) => p.file.endsWith('0015_delete-using.sql'))).toBe(true);
  });

  test('@ARCH-01c UPDATE ... FROM a JOIN b, all unaliased, reports all three tables', () => {
    const problems = lintMigrations(lintDir('unaliased-update-from-join'));
    const tables = problems.map((p: Problem) => p.table).sort();
    expect(tables, JSON.stringify(problems)).toEqual(['ticket', 'ticket_cc', 'ticket_event']);
    expect(problems.every((p: Problem) => p.file.endsWith('0015_update-from-join.sql'))).toBe(true);
  });
});

describe('@ARCH-01c The migration lint follows the spec: FORCE switches it must recognise', () => {
  // [description, fixture directory, migration file]
  const unforced = [
    [
      'NO FORCE combined with ADD COLUMN',
      'no-force-with-add-column',
      '0015_no-force-add-column.sql',
    ],
    ['NO FORCE with IF EXISTS', 'no-force-if-exists', '0015_no-force-if-exists.sql'],
    ['DISABLE ROW LEVEL SECURITY', 'disable-rls', '0015_disable-rls.sql'],
  ] as const;

  test.each(unforced)(
    '@ARCH-01c reports ticket when %s is left unforced at end of file',
    (_what, directory, file) => {
      const problems = lintMigrations(lintDir(directory));
      const match = problems.find((p: Problem) => p.file.endsWith(file) && p.table === 'ticket');
      expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
      expect(match?.problem).toMatch(/force|row level security/i);
      expect(problems.every((p: Problem) => p.table === 'ticket')).toBe(true);
    },
  );

  test('@ARCH-01c accepts NO FORCE IF EXISTS, the statement, then FORCE IF EXISTS', () => {
    expect(lintMigrations(lintDir('template-ok-if-exists'))).toEqual([]);
  });
});

describe('@ARCH-01c The migration lint follows the spec: row_security through a function', () => {
  test('@ARCH-01c reports set_config(row_security) after the guard with table *', () => {
    const problems = lintMigrations(lintDir('set-config-row-security'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_set-config.sql') && p.table === '*',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/row_security/i);
    expect(problems.every((p: Problem) => p.table === '*')).toBe(true);
  });
});

describe('@ARCH-01c The migration lint follows the spec: a frozen exemption list, not a number', () => {
  test.each([
    ['0000_sneaky.sql', 'exempt-list-sneaky'],
    ['0007_extra.sql', 'exempt-list-extra'],
  ] as const)(
    '@ARCH-01c %s is not one of the 14 existing migrations, so it must start with the guard',
    (file, directory) => {
      const problems = lintMigrations(lintDir(directory));
      const match = problems.find((p: Problem) => p.file.endsWith(file) && p.table === '*');
      expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
      expect(match?.problem).toMatch(/guard|row_security/i);
    },
  );
});

describe('@ARCH-01c The migration lint follows the spec: copying tenant rows out of RLS', () => {
  // The copy loses RLS, so it is reported even when the template surrounds it.
  const copies = [
    ['CREATE TABLE AS', 'create-table-as', '0015_copy-ticket.sql'],
    [
      'CREATE TABLE AS inside the template',
      'create-table-as-with-template',
      '0015_copy-ticket-template.sql',
    ],
    ['CREATE MATERIALIZED VIEW', 'create-materialized-view', '0015_ticket-mv.sql'],
    [
      'CREATE MATERIALIZED VIEW inside the template',
      'create-materialized-view-with-template',
      '0015_ticket-mv-template.sql',
    ],
  ] as const;

  test.each(copies)('@ARCH-01c reports ticket for %s', (_what, directory, file) => {
    const problems = lintMigrations(lintDir(directory));
    const match = problems.find(
      (p: Problem) =>
        p.file.endsWith(file) &&
        p.table === 'ticket' &&
        /copy|unprotected|materiali[sz]ed|create table as/i.test(p.problem),
    );
    expect(match, `no copy problem for ticket: ${JSON.stringify(problems)}`).toBeDefined();
  });
});

describe('@ARCH-01c The migration lint follows the spec: E-strings', () => {
  test('@ARCH-01c an E-string with an escaped quote does not hide a later UPDATE', () => {
    const problems = lintMigrations(lintDir('e-string'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_e-string.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
  });
});

describe('@ARCH-01c The migration lint follows the spec: DISABLE needs ENABLE, and copies into new tables', () => {
  test('@ARCH-01c reports ticket when FORCE follows DISABLE without ENABLE', () => {
    const problems = lintMigrations(lintDir('disable-then-force'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_disable-then-force.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/enable|row level security/i);
    expect(problems.every((p: Problem) => p.table === 'ticket')).toBe(true);
  });

  test('@ARCH-01c accepts DISABLE, ENABLE, FORCE in that order', () => {
    expect(lintMigrations(lintDir('disable-enable-force-ok'))).toEqual([]);
  });

  test('@ARCH-01c reports ticket when its rows are copied into a table created in the same file', () => {
    const problems = lintMigrations(lintDir('insert-into-new-table-copy'));
    const match = problems.find(
      (p: Problem) => p.file.endsWith('0015_copy-into-new.sql') && p.table === 'ticket',
    );
    expect(match, `no problem reported: ${JSON.stringify(problems)}`).toBeDefined();
    expect(match?.problem).toMatch(/copy|unprotected/i);
  });
});

// Fix round 1c (security finding M1). Rule: any statement that writes to a non-tenant table and
// reads a tenant table is a copy, whatever its first word. Each fixture has its own directory.
describe('@ARCH-01c The migration lint follows the spec: copies hidden behind another first word', () => {
  const copies = [
    ['a WITH-led INSERT', 'copy-cte-insert', '0015_copy-cte-insert.sql'],
    [
      'a DELETE ... RETURNING CTE feeding an INSERT',
      'copy-cte-delete-returning',
      '0015_copy-cte-delete-returning.sql',
    ],
    [
      'an UPDATE of a global table FROM ticket',
      'copy-update-global',
      '0015_copy-update-global.sql',
    ],
    ['a MERGE into a global table USING ticket', 'copy-merge-global', '0015_copy-merge-global.sql'],
  ] as const;

  test.each(copies)('@ARCH-01c reports ticket as a copy for %s', (_what, directory, file) => {
    const problems = lintMigrations(lintDir(directory));
    const match = problems.find(
      (p: Problem) =>
        p.file.endsWith(file) && p.table === 'ticket' && /copy|unprotected/i.test(p.problem),
    );
    expect(match, `no copy problem for ticket: ${JSON.stringify(problems)}`).toBeDefined();
  });
});

describe('@ARCH-01c The migration lint reads the whole FROM list and every DO block (security re-review L5, L6)', () => {
  // L5: the copy rule must see a tenant table after a subquery, a function or inside a bracketed join.
  test.each([
    ['a subquery before it', 'copy-from-after-subquery', '0015_from-after-subquery.sql', 'ticket'],
    ['a function before it', 'copy-from-after-function', '0015_from-after-function.sql', 'ticket'],
    [
      'a bracketed join around it',
      'copy-from-bracketed-join',
      '0015_from-bracketed-join.sql',
      'ticket',
    ],
  ] as const)(
    '@ARCH-01c reports ticket as a copy when FROM has %s',
    (_what, directory, file, table) => {
      const problems = lintMigrations(lintDir(directory));
      const match = problems.find(
        (p: Problem) =>
          p.file.endsWith(file) && p.table === table && /copy|unprotected/i.test(p.problem),
      );
      expect(match, `no copy problem for ${table}: ${JSON.stringify(problems)}`).toBeDefined();
    },
  );

  // L6: row security switched off inside a DO block (or any string or function body) is still refused.
  test.each([
    ['NO FORCE with EXECUTE', 'force-inside-do', '0015_force-inside-do.sql'],
    ['NO FORCE with plain statements', 'force-inside-do-plain', '0015_force-inside-do-plain.sql'],
    ['DISABLE with EXECUTE', 'disable-inside-do', '0015_disable-inside-do.sql'],
    [
      'DISABLE with plain statements',
      'disable-inside-do-plain',
      '0015_disable-inside-do-plain.sql',
    ],
  ] as const)('@ARCH-01c reports %s inside a DO block against ticket', (_what, directory, file) => {
    const problems = lintMigrations(lintDir(directory));
    const match = problems.find(
      (p: Problem) =>
        p.file.endsWith(file) &&
        p.table === 'ticket' &&
        /row level security|do block|function/i.test(p.problem),
    );
    expect(match, `no row-security problem for ticket: ${JSON.stringify(problems)}`).toBeDefined();
  });

  test('@ARCH-01c accepts a DO block with no row-security text that touches no tenant table', () => {
    expect(lintMigrations(lintDir('do-block-ok'))).toEqual([]);
  });
});

describe('@ARCH-01c The copy rule finds a tenant table anywhere and ignores reserved words (architect recheck, fix round 3)', () => {
  // The tenant table is not the first FROM item, or the target is a schema-qualified non-tenant table.
  test.each([
    [
      'CREATE TABLE AS after a subquery',
      'copy-ctas-after-subquery',
      '0015_ctas-after-subquery.sql',
      'ticket',
    ],
    [
      'SELECT INTO after a function',
      'copy-select-into-after-function',
      '0015_select-into-after-function.sql',
      'ticket',
    ],
    [
      'a materialized view over a bracketed join',
      'copy-matview-bracketed-join',
      '0015_matview-bracketed-join.sql',
      'ticket',
    ],
    [
      'an insert into a schema-qualified table',
      'copy-insert-other-schema',
      '0015_insert-other-schema.sql',
      'ticket',
    ],
    ['a quoted "group" table', 'copy-quoted-group', '0015_quoted-group.sql', 'group'],
  ] as const)('@ARCH-01c reports %s as a copy', (_what, directory, file, table) => {
    const problems = lintMigrations(lintDir(directory));
    const match = problems.find(
      (p: Problem) =>
        p.file.endsWith(file) && p.table === table && /copy|unprotected/i.test(p.problem),
    );
    expect(match, `no copy problem for ${table}: ${JSON.stringify(problems)}`).toBeDefined();
  });

  // Unquoted `group` and `user` are keywords (GROUP BY, USER, current_user), not the tenant tables.
  test.each([
    ['GROUP BY in a global-table update', 'global-write-group-by-ok'],
    ['the user and current_user keywords in a global-table update', 'global-write-user-keyword-ok'],
  ] as const)('@ARCH-01c does not report %s', (_what, directory) => {
    expect(lintMigrations(lintDir(directory))).toEqual([]);
  });
});
