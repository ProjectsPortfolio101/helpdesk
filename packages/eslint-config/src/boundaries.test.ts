// INFRA-03: the dependency rules of docs/architecture/repo-structure.md ("Dependency rules") as ESLint
// results. Every case lints code as if it sat at a repo path, with the repository's own root config, so a
// block that is missing, mis-scoped or overridden by a later block shows up as a failing row.
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { errorRuleIds, lintAs, readFixture, REPO_ROOT } from '../fixtures/lint-text.fixture';

/** Rule ids that carry a boundary: ESLint's own and the typescript-eslint twin (allowTypeImports). */
const BOUNDARY_RULES = ['no-restricted-imports', '@typescript-eslint/no-restricted-imports'];

/** The boundary-rule messages ESLint reports for `source` at `repoPath`. */
async function boundaryErrors(repoPath: string, source: string): Promise<string[]> {
  const messages = await lintAs(repoPath, source);
  return messages
    .filter((m) => m.severity === 2 && m.ruleId !== null && BOUNDARY_RULES.includes(m.ruleId))
    .map((m) => m.message);
}

interface Case {
  /** Repo path the code pretends to live at. */
  readonly at: string;
  /** The module specifier imported. */
  readonly spec: string;
  /** Import statement; defaults to a value import of `spec`. */
  readonly code?: string;
}

const value = (spec: string): string => `import * as dep from '${spec}';\nexport { dep };\n`;
const codeOf = (c: Case): string => c.code ?? value(c.spec);

/**
 * Every row is an import the dependency table or the "Rules inside a workspace" list forbids.
 * Workspaces without a `src/index` entry are tried with a subpath (`@helpdesk/db/tenant`), and a few
 * with the bare name as well, because the table names the package and `exports` decides the form.
 */
const FORBIDDEN: readonly Case[] = [
  // apps/web: never db, services, email, ai, rules, realtime/server (and no model SDK, no socket.io server).
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/db' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/db/tenant' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/email' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/ai' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/rules' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/realtime/server' },
  { at: 'apps/web/src/app/page.tsx', spec: 'socket.io' },
  { at: 'apps/web/src/app/page.tsx', spec: '@anthropic-ai/sdk' },
  // apps/widget: never ui, domain, React, Zod at runtime, api-spec values.
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/ui' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/ui/button' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/domain' },
  { at: 'apps/widget/src/main.ts', spec: 'react' },
  { at: 'apps/widget/src/main.ts', spec: 'react-dom' },
  { at: 'apps/widget/src/main.ts', spec: 'zod' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/api-spec/schemas/ticket' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/db' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/realtime/server' },
  // apps/api: never other apps, ui, testing (outside test files), model SDKs.
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/web' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/worker' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/widget' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/ui' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/testing/containers/stack' },
  { at: 'apps/api/src/app.ts', spec: 'ollama' },
  // apps/worker: never other apps, ui, testing (outside test files).
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/api' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/web' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/ui' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/testing/clock' },
  // packages/domain: nothing internal.
  { at: 'packages/domain/src/ticket/lifecycle.ts', spec: '@helpdesk/db' },
  { at: 'packages/domain/src/ticket/lifecycle.ts', spec: '@helpdesk/api-spec/schemas/ticket' },
  { at: 'packages/domain/src/ticket/lifecycle.ts', spec: '@helpdesk/i18n' },
  // packages/api-spec: domain only.
  { at: 'packages/api-spec/src/x.ts', spec: '@helpdesk/rules' },
  { at: 'packages/api-spec/src/x.ts', spec: '@helpdesk/db/schema/tickets' },
  { at: 'packages/api-spec/src/x.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  // packages/rules: never db, services, apps.
  { at: 'packages/rules/src/evaluate.ts', spec: '@helpdesk/db' },
  { at: 'packages/rules/src/evaluate.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'packages/rules/src/evaluate.ts', spec: '@helpdesk/api' },
  // packages/i18n: nothing internal.
  { at: 'packages/i18n/src/format.ts', spec: '@helpdesk/domain' },
  { at: 'packages/i18n/src/format.ts', spec: '@helpdesk/api-spec/schemas/ticket' },
  // packages/ui: never domain, db, services.
  { at: 'packages/ui/src/components/button.tsx', spec: '@helpdesk/domain' },
  { at: 'packages/ui/src/components/button.tsx', spec: '@helpdesk/db' },
  { at: 'packages/ui/src/components/button.tsx', spec: '@helpdesk/services/ticket/update-ticket' },
  // packages/db: never services, rules, apps.
  { at: 'packages/db/src/tenant.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'packages/db/src/tenant.ts', spec: '@helpdesk/rules' },
  { at: 'packages/db/src/tenant.ts', spec: '@helpdesk/api' },
  // packages/email and packages/ai: never db, services, apps.
  { at: 'packages/email/src/adapter.ts', spec: '@helpdesk/db' },
  { at: 'packages/email/src/adapter.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'packages/email/src/adapter.ts', spec: '@helpdesk/worker' },
  { at: 'packages/ai/src/gateway/gateway.ts', spec: '@helpdesk/db' },
  { at: 'packages/ai/src/gateway/gateway.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'packages/ai/src/gateway/gateway.ts', spec: '@helpdesk/api' },
  // packages/services: never realtime/server, ui, apps.
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/realtime/server' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/ui' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/api' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/worker' },
  // packages/realtime: protocol and client never reach server; server never reaches services, ui, apps.
  { at: 'packages/realtime/src/protocol/events.ts', spec: '#src/server/rooms' },
  { at: 'packages/realtime/src/protocol/events.ts', spec: '../server/rooms' },
  { at: 'packages/realtime/src/protocol/events.ts', spec: 'socket.io' },
  { at: 'packages/realtime/src/client/connect.ts', spec: '#src/server/rooms' },
  { at: 'packages/realtime/src/client/connect.ts', spec: '../server/rooms' },
  { at: 'packages/realtime/src/client/connect.ts', spec: '@helpdesk/db' },
  { at: 'packages/realtime/src/client/connect.ts', spec: 'socket.io' },
  {
    at: 'packages/realtime/src/server/rooms/rooms.ts',
    spec: '@helpdesk/services/chat/send-message',
  },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: '@helpdesk/ui' },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: '@helpdesk/api' },
  // e2e and evals.
  { at: 'e2e/specs/tkt/TKT-01-x.spec.ts', spec: '@helpdesk/web' },
  { at: 'e2e/specs/tkt/TKT-01-x.spec.ts', spec: '@helpdesk/api' },
  { at: 'evals/runner/run.ts', spec: '@helpdesk/db' },
  { at: 'evals/runner/run.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'evals/runner/run.ts', spec: '@helpdesk/api' },
  // Rules inside a workspace.
  { at: 'apps/api/src/routes/tickets/tickets.routes.ts', spec: '#src/realtime/gateways' },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: 'drizzle-orm' },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: 'drizzle-orm/pg-core' },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: '@helpdesk/db/schema/tickets' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: '#src/routes/tickets/tickets.routes' },
  {
    at: 'apps/web/src/features/inbox/components/list.tsx',
    spec: '#src/features/tickets/api/use-ticket',
  },
  { at: 'apps/web/src/features/inbox/components/list.tsx', spec: '#src/lib/session.server' },
  // socket.io family, model SDKs.
  { at: 'apps/api/src/routes/tickets/tickets.routes.ts', spec: 'socket.io' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: 'socket.io' },
  { at: 'packages/services/src/chat/send-message.ts', spec: 'socket.io' },
  { at: 'apps/web/src/app/page.tsx', spec: 'socket.io-client' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: 'socket.io-client' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@socket.io/redis-streams-emitter' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: '@socket.io/redis-streams-emitter' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@anthropic-ai/sdk' },
  { at: 'apps/api/src/app.ts', spec: '@anthropic-ai/sdk' },
  // Package rules: only apps/api/src/auth/** imports better-auth; only apps/worker/** imports bullmq.
  { at: 'apps/api/src/routes/auth/login.routes.ts', spec: 'better-auth' },
  { at: 'apps/api/src/plugins/session.ts', spec: 'better-auth' },
  { at: 'apps/api/src/plugins/session.ts', spec: 'better-auth/plugins' },
  { at: 'apps/api/src/app.ts', spec: 'better-auth/node' },
  { at: 'apps/web/src/app/page.tsx', spec: 'better-auth' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: 'better-auth' },
  { at: 'packages/services/src/identity/sign-in.ts', spec: 'better-auth' },
  { at: 'packages/db/src/tenant.ts', spec: 'better-auth' },
  { at: 'apps/api/src/app.ts', spec: 'bullmq' },
  { at: 'apps/web/src/app/page.tsx', spec: 'bullmq' },
  { at: 'packages/services/src/email/enqueue-email.ts', spec: 'bullmq' },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: 'bullmq' },
  // Decision D5: inside a workspace, relative imports go up one level at most.
  { at: 'packages/services/src/ticket/update-ticket.ts', spec: '../../chat/send-message' },
  { at: 'packages/services/src/ticket/update-ticket.ts', spec: '../../../db/src/tenant' },
  { at: 'apps/web/src/features/inbox/components/list.tsx', spec: '../../../tickets/x' },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: '../../app' },
  // Same rules reached by other import forms.
  {
    at: 'apps/web/src/app/page.tsx',
    spec: '@helpdesk/db',
    code: "import type { TenantTx } from '@helpdesk/db/tenant';\nexport type T = TenantTx;\n",
  },
  {
    at: 'apps/web/src/app/page.tsx',
    spec: '@helpdesk/db',
    code: "export * from '@helpdesk/db';\n",
  },
  {
    at: 'apps/web/src/app/page.tsx',
    spec: '@helpdesk/db',
    code: "import '@helpdesk/db/tenant';\n",
  },
];

/** Imports the table allows. Each must stay free of boundary errors, so a block is not a blanket ban. */
const ALLOWED: readonly Case[] = [
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/api-spec/client' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/api-spec/schemas/ticket' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/ui' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/i18n' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/domain/ticket/lifecycle' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/realtime/protocol' },
  { at: 'apps/web/src/app/page.tsx', spec: '@helpdesk/realtime/client' },
  { at: 'apps/web/src/features/inbox/components/list.tsx', spec: '../hooks/use-inbox' },
  { at: 'apps/web/src/features/inbox/components/list.tsx', spec: '#src/components/button' },
  { at: 'apps/web/src/features/inbox/components/list.tsx', spec: '#src/hooks/use-session' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/i18n' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/realtime/client' },
  { at: 'apps/widget/src/main.ts', spec: '@helpdesk/realtime/protocol' },
  { at: 'apps/widget/src/main.ts', spec: 'preact' },
  {
    at: 'apps/widget/src/main.ts',
    spec: '@helpdesk/api-spec/schemas/ticket',
    code: "import type { Ticket } from '@helpdesk/api-spec/schemas/ticket';\nexport type T = Ticket;\n",
  },
  { at: 'apps/api/src/routes/tickets/tickets.routes.ts', spec: '@helpdesk/api-spec/fastify' },
  {
    at: 'apps/api/src/routes/tickets/tickets.handlers.ts',
    spec: '@helpdesk/services/ticket/update-ticket',
  },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: './tickets.schema' },
  { at: 'apps/api/src/routes/tickets/tickets.handlers.ts', spec: '#src/plugins/errors' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: 'socket.io' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: '@helpdesk/realtime/server' },
  { at: 'apps/api/src/realtime/gateways.ts', spec: '@helpdesk/services/chat/send-message' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/db/client' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/email' },
  { at: 'apps/api/src/app.ts', spec: '@helpdesk/ai' },
  { at: 'apps/api/src/app.test.ts', spec: '@helpdesk/testing/containers/stack' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/services/ticket/update-ticket' },
  { at: 'apps/worker/src/jobs/x.job.ts', spec: '@helpdesk/realtime/server' },
  { at: 'apps/worker/src/jobs/x.job.test.ts', spec: '@helpdesk/testing/clock' },
  { at: 'packages/api-spec/src/x.ts', spec: '@helpdesk/domain/ticket/lifecycle' },
  { at: 'packages/rules/src/evaluate.ts', spec: '@helpdesk/domain/ticket/lifecycle' },
  { at: 'packages/rules/src/evaluate.ts', spec: '@helpdesk/api-spec/rules' },
  { at: 'packages/ui/src/components/button.tsx', spec: '@helpdesk/i18n' },
  { at: 'packages/db/src/tenant.ts', spec: '@helpdesk/domain/ticket/lifecycle' },
  { at: 'packages/db/src/tenant.ts', spec: 'drizzle-orm' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/realtime/protocol' },
  { at: 'packages/services/src/chat/send-message.ts', spec: '@helpdesk/db/tenant' },
  { at: 'packages/services/src/chat/send-message.ts', spec: 'drizzle-orm' },
  { at: 'packages/services/src/ticket/update-ticket.ts', spec: '../chat/send-message' },
  { at: 'packages/services/src/ticket/update-ticket.ts', spec: '#src/chat/send-message' },
  { at: 'packages/realtime/src/client/connect.ts', spec: '../protocol/events' },
  { at: 'packages/realtime/src/client/connect.ts', spec: 'socket.io-client' },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: 'socket.io' },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: '@helpdesk/db/tenant' },
  { at: 'packages/realtime/src/server/rooms/rooms.ts', spec: '@socket.io/redis-streams-emitter' },
  { at: 'packages/ai/src/gateway/gateway.ts', spec: '@anthropic-ai/sdk' },
  { at: 'packages/ai/src/providers/ollama.ts', spec: 'ollama' },
  { at: 'e2e/specs/tkt/TKT-01-x.spec.ts', spec: '@helpdesk/testing/containers/stack' },
  { at: 'e2e/specs/tkt/TKT-01-x.spec.ts', spec: '@helpdesk/api-spec/client' },
  { at: 'e2e/specs/tkt/TKT-01-x.spec.ts', spec: '@helpdesk/realtime/protocol' },
  { at: 'evals/runner/run.ts', spec: '@helpdesk/ai' },
  { at: 'evals/runner/run.ts', spec: '@helpdesk/testing/clock' },
  // better-auth only under apps/api/src/auth; bullmq only under apps/worker.
  { at: 'apps/api/src/auth/session.ts', spec: 'better-auth' },
  { at: 'apps/api/src/auth/plugins/two-factor.ts', spec: 'better-auth/plugins' },
  { at: 'apps/worker/src/queues/email.queue.ts', spec: 'bullmq' },
  { at: 'apps/worker/src/jobs/email/send-email.job.ts', spec: 'bullmq' },
];

describe('@INFRA-03 Imports follow the dependency rules of repo-structure.md', () => {
  it('@unit A forbidden import fails verify: apps/web importing @helpdesk/db is reported by no-restricted-imports', async () => {
    // Given a file in apps/web imports @helpdesk/db (fixture web-imports-db)
    const source = readFixture('web-imports-db');

    // When the lint step runs over it (the root config, as `pnpm lint` does)
    const messages = await lintAs('apps/web/src/app/tickets/page.tsx', source);

    // Then it fails, naming the boundary rule and the package
    const boundary = messages.filter(
      (m) => m.severity === 2 && m.ruleId !== null && BOUNDARY_RULES.includes(m.ruleId),
    );
    expect(boundary.length, `lint messages: ${JSON.stringify(messages)}`).toBeGreaterThan(0);
    expect(boundary[0]?.message).toContain('@helpdesk/db');
  });

  it('@unit A forbidden import fails verify: the eslint command exits 1 and names no-restricted-imports', () => {
    // The same fixture through the real CLI the root `lint` script runs, with the path given on stdin.
    const run = spawnSync(
      'pnpm',
      [
        'exec',
        'eslint',
        '--max-warnings',
        '0',
        '--format',
        'json',
        '--stdin',
        '--stdin-filename',
        'apps/web/src/app/tickets/page.tsx',
      ],
      { cwd: REPO_ROOT, input: readFixture('web-imports-db'), encoding: 'utf8' },
    );

    const report = JSON.parse(run.stdout || '[]') as { messages: { ruleId: string | null }[] }[];
    const ruleIds = report.flatMap((f) => f.messages.map((m) => m.ruleId));
    expect(ruleIds, `stderr: ${run.stderr}`).toContain('no-restricted-imports');
    expect(run.status).toBe(1);
  }, 120_000);

  it.each(FORBIDDEN)('@unit forbidden: $at imports $spec', async (c) => {
    const errors = await boundaryErrors(c.at, codeOf(c));

    expect(errors.length, `${c.at} importing ${c.spec} was not reported`).toBeGreaterThan(0);
  });

  it.each(ALLOWED)('@unit allowed: $at imports $spec', async (c) => {
    const errors = await boundaryErrors(c.at, codeOf(c));

    expect(errors).toEqual([]);
  });

  it('@unit the harness lints virtual paths with the real root config (a barrel export is reported)', async () => {
    const messages = await lintAs('apps/web/src/app/page.tsx', "export * from './x';\n");

    expect(errorRuleIds(messages)).toContain('no-restricted-syntax');
  });

  it('@unit no other rule fires on the clean fixture, so a boundary error is the boundary rule', async () => {
    const messages = await lintAs(
      'packages/services/src/ticket/ticket.repository.ts',
      readFixture('tenant-safe'),
    );

    expect(errorRuleIds(messages)).toEqual([]);
  });
});
