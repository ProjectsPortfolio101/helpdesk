# Template: Vitest unit and integration tests

**Unit, copy to:** `<file>.test.ts` beside the file under test (pure logic in `domain`, `rules`, utils).
**Integration, copy to:** `<area>.integration.test.ts` beside the route, use case or job.
**Rules:** one test per Gherkin scenario, named with the scenario title; the `describe` carries the
story tag, the test carries the level tag. Assert behaviour, not mocks. Fake time with
`vi.useFakeTimers()`; never sleep. Vitest 5 clears mocks by default: set them up inside each test.
Synthetic people only (`@example.com`, `+44 7700 900xxx`).

```ts
// Unit tests for ticket status transitions. Story: TKT-01.
import { describe, expect, it } from 'vitest';
import { applyTicketChanges } from './lifecycle';
import { aTicket, anAgent } from '@helpdesk/testing/factories/ticket.factory';

describe('@TKT-01 Track every request as a ticket with a clear lifecycle', () => {
  it('@unit A solved ticket reopens when the customer replies', () => {
    const solved = aTicket({ status: 'solved' });

    const result = applyTicketChanges(solved, { status: 'open' }, anAgent());

    expect(result.ok).toBe(true);
    expect(result.ok && result.diff).toContainEqual({ field: 'status', from: 'solved', to: 'open' });
  });

  // Scenario Outline: one row per Examples line, so a failure names the row.
  it.each([
    { from: 'closed', to: 'open' },
    { from: 'closed', to: 'pending' },
  ])('@unit A closed ticket cannot move to $to', ({ from, to }) => {
    const result = applyTicketChanges(aTicket({ status: from }), { status: to }, anAgent());
    expect(result).toEqual({ ok: false, reason: 'ticket.closed_is_final' });
  });
});
```

```ts
// API tests for PATCH /tickets/:id, including tenant isolation. Story: TKT-01.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startStack, type TestStack } from '@helpdesk/testing/containers/stack';
import { twoTenants } from '@helpdesk/testing/tenancy/two-tenants';
import { buildApp } from '#src/app';

let stack: TestStack;
let app: Awaited<ReturnType<typeof buildApp>>;

beforeAll(async () => {
  stack = await startStack(); // Postgres 18 (migrated, RLS on, app role) + Valkey 9, once per worker
  app = await buildApp({ env: stack.env });
});
beforeEach(() => stack.reset()); // truncates data; never rely on test order
afterAll(async () => {
  await app.close();
});

describe('@TKT-01 Track every request as a ticket with a clear lifecycle', () => {
  it('@api An agent solves a ticket', async () => {
    const { a } = await twoTenants(stack);
    const ticket = await a.seed.ticket({ status: 'open' });

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/tickets/${ticket.id}`,
      headers: { ...a.agentHeaders, 'if-match': ticket.etag },
      payload: { status: 'solved' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: 'solved' });
  });

  it('@api @security Another workspace cannot update the ticket', async () => {
    const { a, b } = await twoTenants(stack);
    const ticket = await a.seed.ticket({ status: 'open' });

    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/tickets/${ticket.id}`,
      headers: { ...b.agentHeaders, 'if-match': ticket.etag },
      payload: { status: 'solved' },
    });

    expect(res.statusCode).toBe(404); // PRD 15: another tenant's id is "not found", never 403
    await expect(a.db.ticketStatus(ticket.id)).resolves.toBe('open'); // and the database refused too
  });
});
```
