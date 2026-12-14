// INFRA-03 checkable rule: the two package rules, each failing on its own fixture.
// Only apps/api/src/auth/** imports better-auth; only apps/worker/** imports bullmq.
import { describe, expect, it } from 'vitest';
import { lintAs, readFixture } from '../fixtures/lint-text.fixture';

/** Error messages of the boundary rule family for one file. */
async function restrictedImportMessages(repoPath: string, source: string): Promise<string[]> {
  const messages = await lintAs(repoPath, source);
  return messages
    .filter((m) => m.severity === 2 && /(^|\/)no-restricted-imports$/.test(m.ruleId ?? ''))
    .map((m) => m.message);
}

describe('@INFRA-03 Package rules: better-auth stays in the auth folder, bullmq in the worker', () => {
  it('@unit better-auth imported outside apps/api/src/auth fails lint and names the package', async () => {
    const messages = await restrictedImportMessages(
      'apps/api/src/routes/auth/login.routes.ts',
      readFixture('better-auth-outside-auth'),
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages.join('\n')).toContain('better-auth');
  });

  it('@unit the same better-auth import is accepted inside apps/api/src/auth', async () => {
    const messages = await restrictedImportMessages(
      'apps/api/src/auth/auth.ts',
      readFixture('better-auth-outside-auth'),
    );

    expect(messages).toEqual([]);
  });

  it('@unit bullmq imported outside apps/worker fails lint and names the package', async () => {
    const messages = await restrictedImportMessages(
      'packages/services/src/email/enqueue-email.ts',
      readFixture('bullmq-outside-worker'),
    );

    expect(messages.length).toBeGreaterThan(0);
    expect(messages.join('\n')).toContain('bullmq');
  });

  it('@unit the same bullmq import is accepted inside apps/worker', async () => {
    const messages = await restrictedImportMessages(
      'apps/worker/src/queues/email.queue.ts',
      readFixture('bullmq-outside-worker'),
    );

    expect(messages).toEqual([]);
  });
});
