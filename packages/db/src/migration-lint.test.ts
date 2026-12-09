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

  test('@ARCH-01c exempts migrations numbered 0001 to 0014', () => {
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
