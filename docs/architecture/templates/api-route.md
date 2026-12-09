# Template: API route and handler

**Copy to:** `apps/api/src/routes/<area>/<area>.routes.ts` and `<area>.handlers.ts`
**Test:** `<area>.integration.test.ts` beside them (see [vitest-test.md](vitest-test.md)).
**Rules:** routes declare; handlers translate; use cases decide. No SQL, no Drizzle and no business rule
in this folder. Schemas come from `@helpdesk/api-spec`, never written here. Every unsafe route takes
`Idempotency-Key`; ticket updates take `If-Match`.

```ts
// Routes for /api/v1/tickets: paths, schemas, auth and capability checks. Story: TKT-01. ADR: 0001.
import type { FastifyPluginAsync } from 'fastify';
import {
  CreateTicketBody,
  TicketResponse,
  UpdateTicketBody,
  TicketParams,
} from '@helpdesk/api-spec/schemas/ticket.schema';
import { requireCapability } from '#src/auth/require-capability';
import { createTicketHandler, updateTicketHandler } from './tickets.handlers';

/**
 * Registers the ticket routes. Must be registered after the `tenant-context`, `auth` and `errors`
 * plugins: handlers rely on `request.tenant` and `request.actor` being set.
 */
export const ticketRoutes: FastifyPluginAsync = async (app) => {
  // Type provider wiring is decided in ARCH-02a; this shows the intended call shape.
  app.post('/tickets', {
    schema: { body: CreateTicketBody, response: { 201: TicketResponse } },
    preHandler: [requireCapability('ticket.create')],
    handler: createTicketHandler,
  });

  app.patch('/tickets/:id', {
    schema: { params: TicketParams, body: UpdateTicketBody, response: { 200: TicketResponse } },
    // If-Match is enforced by the etag plugin; a stale write becomes a 412 problem (PRD 15).
    config: { requireIfMatch: true },
    preHandler: [requireCapability('ticket.update')],
    handler: updateTicketHandler,
  });
};
```

```ts
// Handlers for /api/v1/tickets: map HTTP to use cases and back. Story: TKT-01.
import type { FastifyReply, FastifyRequest } from 'fastify';
import { createTicket } from '@helpdesk/services/tickets/create-ticket';
import { updateTicket } from '@helpdesk/services/tickets/update-ticket';
import { toTicketResponse } from '@helpdesk/api-spec/schemas/ticket.schema';

/**
 * POST /tickets. Creates a ticket as the signed-in actor.
 * Throws AppError codes from the use case; the errors plugin renders them as RFC 9457.
 */
export async function createTicketHandler(request: FastifyRequest, reply: FastifyReply) {
  const ticket = await createTicket({
    tenantId: request.tenant.id,
    actor: request.actor,
    source: 'agent',
    input: request.body,
  });
  return reply.code(201).send(toTicketResponse(ticket));
}

/** PATCH /tickets/:id. `expectedVersion` comes from If-Match, checked inside the transaction. */
export async function updateTicketHandler(request: FastifyRequest, reply: FastifyReply) {
  const ticket = await updateTicket({
    tenantId: request.tenant.id,
    actor: request.actor,
    source: 'agent',
    ticketId: request.params.id,
    expectedVersion: request.ifMatch,
    changes: request.body,
  });
  return reply.send(toTicketResponse(ticket));
}
```

Register the plugin once in `apps/api/src/app.ts` under the `/api/v1` prefix. Never import from
`apps/api/src/realtime/`.
