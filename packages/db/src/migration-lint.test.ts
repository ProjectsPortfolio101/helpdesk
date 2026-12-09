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
