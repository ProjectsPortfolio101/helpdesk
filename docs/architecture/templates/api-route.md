# Template: API route and handler

**Copy to:** `apps/api/src/routes/<area>/<area>.routes.ts` and `<area>.handlers.ts`
**Test:** `<area>.integration.test.ts` beside them (see [vitest-test.md](vitest-test.md)).
**Rules:** the contract declares; routes connect; handlers translate; use cases decide. No SQL, no
Drizzle and no business rule in this folder. Paths, methods, schemas and capabilities are **never
written here**: they come from the operation in `@helpdesk/api-spec` (ADR 0008). If the operation
you need is not in the contract, add it there first (ADR 0008 section 9).

```ts
// Routes for the Tickets resource: connects each contract operation to its handler.
// Story: TKT-01. ADR: 0008.
import type { FastifyPluginAsync } from 'fastify';
import { registerContract } from '@helpdesk/api-spec/fastify';
import { createTicketHandler, updateTicketHandler } from './tickets.handlers';

/**
 * Registers the ticket routes from the contract. Must be registered inside the `/api/v1` plugin,
 * after the `tenant-context`, `auth` and `errors` plugins. Those plugins read the operation from
 * `request.routeOptions.config.contractOperation`, so the session, capability, CSRF, rate limit,
 * Idempotency-Key and If-Match checks need no code here.
 */
export const ticketRoutes: FastifyPluginAsync = async (app) => {
  await registerContract(
    app,
    { createTicket: createTicketHandler, updateTicket: updateTicketHandler },
    // The `errors` plugin already renders RFC 9457 problems and logs unknown errors.
    { errorHandler: false },
  );
};
```

```ts
// Handlers for the Tickets resource: map HTTP to use cases and back. Story: TKT-01. ADR: 0008.
import type { ContractHandler } from '@helpdesk/api-spec/fastify';
import { createTicket } from '@helpdesk/services/tickets/create-ticket';
import { updateTicket } from '@helpdesk/services/tickets/update-ticket';
import { toTicketResponse } from './tickets.mappers';

/**
 * POST /tickets. `request.body` is already validated and typed from the contract. Returns the
 * body; `registerContract` sets 201 because the operation declares one success status.
 * A `ProblemError` thrown by the use case becomes an RFC 9457 response in the `errors` plugin.
 */
export const createTicketHandler: ContractHandler<'createTicket'> = async (request, reply) => {
  const ticket = await createTicket({
    tenantId: request.tenant.id,
    actor: request.actor,
    // A staff-only operation, so `agent` (also for an admin or owner). An operation a customer
    // can call passes `end_user` when `request.actor` is an end user (ADR 0006 section 1).
    source: 'agent',
    input: request.body,
  });
  void reply.header('etag', ticket.etag);
  return toTicketResponse(ticket);
};

/**
 * PATCH /tickets/{id}. The contract requires If-Match (428 when missing). The use case compares
 * it inside the transaction and throws `ProblemError('precondition_failed', ..., { extensions:
 * { ticket } })` when it is stale, which the client receives as 412 with the current ticket.
 */
export const updateTicketHandler: ContractHandler<'updateTicket'> = async (request, reply) => {
  const ticket = await updateTicket({
    tenantId: request.tenant.id,
    actor: request.actor,
    source: 'agent',
    ticketRef: request.params.id,
    expectedEtag: request.headers['if-match'],
    changes: request.body,
  });
  void reply.header('etag', ticket.etag);
  return toTicketResponse(ticket);
};
```

Register the plugin once in `apps/api/src/app.ts` under the `/api/v1` prefix. Health operations
(`base: 'root'`) are registered on the root instance instead. Never import from
`apps/api/src/realtime/`.
