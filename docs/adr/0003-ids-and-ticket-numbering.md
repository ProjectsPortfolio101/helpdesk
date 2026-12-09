# ADR 0003: UUIDv7 row IDs made by Postgres, and a gapless ticket number per tenant

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation.
- Story: ARCH-01a (#11). Builds on ADR 0001 (Postgres 18) and ADR 0002 (tenancy).

## Context

Every row needs an ID that is safe to show in URLs, webhooks and exports, and that a later Zendesk
importer can map to. Tickets also need a short number people can say aloud ("ticket 42"), in order
within one workspace (PRD section 14, Conventions). Two workspaces must never learn each other's
volume from an ID or a number.

## Options

**Row IDs**

1. **UUIDv7 from Postgres 18's built-in `uuidv7()`**, as a column default. Time-ordered, so indexes
   stay compact; no extension and no library; the same in api, worker and SQL scripts.
2. **UUIDv4.** Random; works everywhere, but scatters index writes and gives no order.
3. **`bigint` identity.** Smallest and fastest, but one shared counter shows every tenant how busy
   the whole service is, and IDs are guessable.

**Ticket numbers**

1. **One counter row per tenant, locked while the ticket is inserted.** Gapless and in order.
   Two tickets for the same tenant are created one after the other, not at the same instant.
2. **One Postgres sequence per tenant.** Fast, but leaves gaps after a rollback, needs DDL at
   sign-up (the app role may not create objects, ADR 0002) and does not suit thousands of tenants.
3. **`max(number) + 1` with a retry on conflict.** No extra table, but it races under load and
   every caller must remember the retry.

## Decision

**IDs: option 1.** Every table with its own `id` has `id uuid NOT NULL DEFAULT uuidv7()`, and its
primary key is `(tenant_id, id)` (`tenant` itself: `id uuid PRIMARY KEY DEFAULT uuidv7()`). Link
and one-per-parent tables (for example `group_membership`, `ticket_cc`, `ticket_metrics`,
`kb_translation`, `tenant_settings`, `ticket_counter`) have no `id`: their primary key is their
parent keys, starting with `tenant_id`. Every foreign key carries `tenant_id` (ADR 0002). Application code may let
the database make the ID or pass its own UUIDv7; it never passes another kind. An ID is not a
secret: access is decided by RLS and permissions, never by an ID being hard to guess. Secrets
(widget secret, visitor token) are separate random values stored as hashes. **One-way door** once
IDs appear in URLs and webhooks.

**Ticket numbers: option 1.** `ticket.number` is `integer NOT NULL DEFAULT next_ticket_number()`
with `UNIQUE (tenant_id, number)`. The function upserts the tenant's row in `ticket_counter`
(tenant-owned, under RLS) and returns `last_number`; the row lock lasts until the inserting
transaction ends. Numbers start at 1. A rolled-back insert gives its number back. With no tenant
context the insert fails. Application code never sets `number`. Customers and URLs use the number;
the API accepts and returns both `id` and `number`. **Cheap to change**: it is one function body.

## Consequences

- No code path can create a ticket without a number, and no story writes numbering logic.
- Ticket creation is serialised per tenant for the length of the creating transaction. Keep that
  transaction short: no network call inside it (side effects go through the outbox anyway).
- UUIDv7 shows when a row was created. Accepted: `created_at` is already in every API response.
- A bulk import (V1 Zendesk importer) must set `number` itself and then move `ticket_counter`
  forward; that story needs its own rule.
- G4: nothing blocks the move; `uuidv7()` is core Postgres 18.

## How it is tested (fitness checks)

- `UNIQUE (tenant_id, number)` and the composite keys are in migration `0004_tickets.sql`; the
  database rejects a duplicate whatever the code does.
- `packages/db/src/rls.integration.test.ts` fails if any foreign key between tenant-owned tables
  lacks `tenant_id`, and `tenant-isolation.integration.test.ts` covers `ticket_counter`.
- **Not covered by a committed test yet:** "ten tickets created at once get ten consecutive
  numbers, and a rollback leaves no gap". The architect checked it by hand on Postgres 18 with a
  throwaway script (numbers 3, 4, then 5 to 12 from eight parallel inserts). TKT-01 must add it as
  an integration test.

## Revisit when

Ticket creation shows lock waits (p95 of ticket insert over 50 ms for one tenant), or a tenant
needs more than one numbering series (per brand).

## Questions Mohsin checks at G0

1. Must ticket numbers be gapless, or only increasing? Gapless is what costs the per-tenant lock.
2. Is it acceptable that an ID reveals when its row was created?
3. Should a tenant be able to choose its first ticket number (for example start at 1000)?
