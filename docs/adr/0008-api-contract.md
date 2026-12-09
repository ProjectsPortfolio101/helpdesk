# ADR 0008: The API contract is a list of Zod operations; the OpenAPI document, the Fastify routes and the client are all built from it

- Status: Proposed. Accepted when Mohsin signs gate G0.
- Deciders: Mohsin, on the architect's recommendation. Needs security review (CLAUDE.md rule 5).
- Story: ARCH-02a (#12). Builds on ADR 0001 (Zod is the source, `openapi.json` is generated),
  ADR 0003 (IDs and ticket numbers), ADR 0005 (Better Auth), ADR 0006 and 0007 (events, audit).
- Longer than one page on purpose: section 9 is backend-dev's brief for every other resource.

## Context

Every feature story adds endpoints, and five agents write them. Without one enforced contract,
each endpoint drifts: one paginates by offset, one returns camelCase, one forgets its error
shape, one is public by accident. PRD section 15 sets the conventions and ADR 0001 says the Zod
schemas are the source. This ADR decides the tools, how an operation is declared, and which
checks fail the build when a convention is broken. It is expensive to change once P1 stories
build on it, and the wire format (paths, field names, problem types) is a one-way door once
integrators exist.

## Options

**Fastify Zod type provider** (turns the Zod schemas into Fastify validation)

| Option | For | Against |
| --- | --- | --- |
| A. `fastify-type-provider-zod` 7 (chosen) | The provider the Fastify ecosystem uses; supports Zod 4; gives the validator, the serializer and a typed validation error. Confined to two files, so cheap to replace. | Declares peer packages for its Swagger transform (`@fastify/swagger`, `openapi-types`) that we do not use and do not install. |
| B. `fastify-zod-openapi` 5 | Validation and OpenAPI from one author. | Brings its own OpenAPI generator (`zod-openapi`) and `@fastify/swagger`, so it decides option 2 below for us; fewer users. |
| C. Our own two compilers (about 40 lines) | No dependency. | We would own request validation glue, the most security-sensitive code in the package, for no gain. |

**OpenAPI generator** (turns the Zod schemas into `openapi.json`)

| Option | For | Against |
| --- | --- | --- |
| A. Zod 4's own `z.toJSONSchema` plus our document builder, about 400 lines (chosen) | The hard part, schema conversion, is done by Zod itself, in the JSON Schema dialect OpenAPI 3.1 uses, so it can never lag a Zod release. The builder is where our rules live: the standard error set, security from `access`, `x-capability`, sorted output. No timestamps and a fixed key order, so the drift check is stable. | We own the document assembly. Covered by validating against the official OpenAPI 3.1 schema in every test run. |
| B. `zod-openapi` 6 | Maintained; also built on `z.toJSONSchema`. | Still needs our glue for errors, security and capabilities, so it saves about 80 lines. Names components through Zod's global registry, which other libraries also write to, and renames a component when its request and response forms differ. |
| C. `@asteasolutions/zod-to-openapi` 9 | The most used. | Has its own schema converter, which has lagged Zod releases before; patches Zod's prototype. |
| D. `@fastify/swagger` with the provider's transform | One path from routes to document. | The document would come from a booted Fastify app, so generating it needs the server, and its key order belongs to a plugin: an upgrade could change `openapi.json` with no contract change. |

**Typed client**

| Option | For | Against |
| --- | --- | --- |
| A. Our generator: `openapi.json` to one TypeScript file with no imports (chosen) | Runs on TypeScript 7. No runtime dependency, no Zod, so web, e2e and (types only) the widget can use it. | We own a JSON Schema to TypeScript converter (about 100 lines). It stops the build on any keyword it cannot express; it never writes `unknown` silently. |
| B. `openapi-typescript` 7 with `openapi-fetch` | The standard choice. | Needs the TypeScript 5 compiler API (`ts.factory`), which TypeScript 7 does not ship (checked 9 Dec 2026: `typescript@7.0.2` exports no `factory`). It would bring back the second compiler ADR 0001 removed. |
| C. `@hey-api/openapi-ts` 0.99 | Generates a full SDK. | Same TypeScript 5 or 6 requirement; pre-1.0. |

## Decision

### 1. Tools and where they sit

- Type provider: `fastify-type-provider-zod` 7. Generator: `z.toJSONSchema` plus
  `src/generate/build-openapi-document.ts`. Client: `src/generate/build-client.ts`.
- `pnpm --filter @helpdesk/api-spec generate` builds the document, runs the spec lint, and only
  if it is clean writes `openapi.json` and `src/client/api-client.ts`, formatted with the repo's
  Prettier config. Running it twice changes nothing. Both files are committed.
- `registerContract(app, handlers)` from `@helpdesk/api-spec/fastify` is the only way a contract
  route is created. `handlers` is keyed by `operationId`; method, path and schemas come from the
  contract. It installs the Zod validator and serializer and, unless told not to, the RFC 9457
  error handler. apps/api never writes a path or a schema by hand.
- Responses pass through the response schema: a field that is not in the contract is removed, and
  a body that does not fit is a 500. A handler cannot leak a column by returning a whole row.
- Each route carries its operation at `request.routeOptions.config.contractOperation`. The hooks
  in apps/api (session, capability, CSRF, rate limit, `Idempotency-Key`, `If-Match`) read it there.

### 2. How an operation is declared

One `defineOperation({...})` per HTTP operation, in `src/schemas/<resource>.schema.ts`, added to
the list in `src/schemas/operations.ts`. An operation not on that list does not exist.

| Field | Rule |
| --- | --- |
| `operationId` | camelCase `<verb><Noun>`, unique. It is the handler key and the client method. |
| `method`, `path` | Path relative to the base, `{snake_case}` placeholders, snake_case segments. |
| `base` | `api` (default, `/api/v1` on the workspace host), `root` (health checks), `apex` (workspace signup, before a workspace exists). |
| `access` | `{ kind: 'session', capability }`, `{ kind: 'visitor_token', capability }` or `{ kind: 'public' }`. `capability` is one name from the PRD section 17 matrix (`src/schemas/capabilities.ts`); a name that is not in the matrix does not compile. It is written to the document as `x-capability`. It is the capability needed to call the operation at all; a finer check that depends on the body or the record (an internal note, an agent's scope) is made by the use case and named in `description`. |
| `params`, `query`, `headers`, `body` | Zod schemas. Every object in a request body is `z.strictObject`: an unknown key is a 400 naming it. The generator refuses a request schema that accepts unknown keys. |
| `responses` | Success statuses (200, 201, 202, 204) with a named schema. `etag: true` declares the `ETag` header. |
| `errors`, `problemSchemas` | Error statuses beyond the standard set. The generator always adds 400, 429 and `default`; 401 and 403 unless the operation is public; 404 when the path has a parameter; 409 and 422 on unsafe operations that honour `Idempotency-Key`. |
| `servedBy` | `'better-auth'` for section 6; written as `x-served-by`. |

Every request body and response body is registered with `named('<PascalCase>', schema)` and
becomes `#/components/schemas/<Name>`. A schema used in both a request and a response must read
the same in both; if defaults or strictness make them differ, the generator stops and asks for a
separate request schema.

### 3. Conventions (PRD section 15), all from `src/schemas/conventions.ts`

- **Names and values.** snake_case JSON, UUID `id`, UTC ISO 8601 timestamps with `Z`. Enum values
  are snake_case (`on_hold`). A ticket path accepts the UUID or the number (ADR 0003).
- **Pagination.** `listQuery(...)` gives `page[size]` (1 to 100, default 50) and `page[after]`.
  `listResponse('<plural>', Item, sideloads)` gives `{ <plural>: [...], meta: { has_more,
  after_cursor }, links: { next } }`. Cursors are opaque. Every GET whose 200 body holds an
  array at the top level is a list and must paginate; there is no offset pagination.
- **Side-loading.** `include=users,groups,organizations` (only the names the operation allows)
  adds each as a top-level array, each record once. A side-load is a summary (`id`, `name`, and
  `role` for users), never contact details, so `include=users` cannot hand a customer another
  person's email address. The full record comes from its own resource.
- **`Idempotency-Key`.** Every POST, PUT, PATCH and DELETE declares `headers: unsafeHeaders`. The
  header is optional. Same key and same body within 24 hours returns the first result; same key
  with a different body is 422 `idempotency_key_reused`; same key while the first is running is
  409 `idempotency_key_in_use`. Responses of operations on the public list or served by Better
  Auth are **never stored or replayed** (they can carry a session cookie); the header is accepted
  there and ignored.
- **`If-Match` and 412.** `GET` and every write of a ticket return a strong `ETag`.
  `PATCH /tickets/{id}` declares `headers: ifMatchHeaders`: the header is required. Missing is
  428 `precondition_required`; `*` or a weak tag is 400; stale is 412 `precondition_failed` with
  the problem plus the current `ticket` (`StaleTicketProblem`). The tag is opaque to clients.
  Recommended source for TKT-01: the ticket's highest `ticket_event.seq` (ADR 0006), which
  changes exactly when the ticket's history does and has no clock precision. Cheap to change.
  Other resources are last-write-wins in the MVP.
- **Rate limit headers** (`RateLimit-*`) are described once, in the document's `info`, not per
  operation; 429 with `Retry-After` is on every operation.

### 4. Problem schema (`src/problems/problem.ts`)

Every error is `application/problem+json`:
`{ type, title, status, detail, instance, errors: [{ field, code, message }] }`.

- `type` is `urn:helpdesk:problem:<code>`, from the fixed list `PROBLEM_TYPES`. Clients branch on
  `type`, never on text. A URN, not a URL, because the product domain is not chosen before G4.
- `errors` is always present. `field` is the snake_case path (`comment.body_md`, `tags[2]`,
  `page[size]`, `if-match`); it is `""` when the body as a whole is at fault.
- `detail` and `message` never repeat request values; a 500 says nothing about its cause.
- Use cases throw `ProblemError(code, detail, { errors, extensions })`. `problemErrorHandler` is
  the only code that renders a problem.

### 5. Security and the named public list

- Security schemes: `session` (HTTP-only cookie), `csrf` (`X-CSRF-Token`, required with the
  session on every unsafe method) and `visitor_token` (the widget's bearer JWT).
- An operation needs a session unless its `access` says otherwise **and** it is on the named
  public list, `src/public-operations/public-operations.ts` (`publicOperations`, exported as
  `@helpdesk/api-spec/public-operations`). The list is written by hand and is not derived from
  the operations: making something public takes two edits in two files, and the second is under
  security review. Each entry names its protection: `rate_limit`, `rate_limit_and_spam_check`,
  `invite_token`, `visitor_token`, `provider_signature` or `returns_no_data`.
- The spec lint fails any operation without the `session` requirement that is not on the list,
  and any entry with no known protection. The generator fails a list entry with no operation.
- IAM-05 (#23) tests against this list: every operation not on it answers 401 without a session.

### 6. Better Auth routes (ADR 0005)

Sign-in, the TOTP step, signup, password reset, invitation acceptance, workspace creation,
"who am I" and sign-out are ordinary contract operations in `src/schemas/auth.schema.ts`, marked
`servedBy: 'better-auth'`. They follow every convention (snake_case, problems, rate limits).
`apps/api/src/auth/` implements each handler by calling Better Auth's server API (`auth.api.*`)
inside the tenant transaction and passing its cookies through. **Better Auth's own HTTP handler
(`/api/auth/*`) is never mounted**: it would expose every endpoint Better Auth ships, in its own
camelCase format, outside the contract and outside the public list. Not proven by the ADR 0005
spike; if one flow cannot be wrapped, that one route is added to the contract by name, never the
catch-all.

### 7. The generated client

`@helpdesk/api-spec/client`: one file, no imports. It exports a type per component, `OperationId`,
`OperationInputs`, `OperationOutputs`, and `createApiClient({ baseUrl, fetch, csrfToken })` with one
method per `operationId`. Errors are thrown as `ApiProblemError` carrying the problem. `apps/web`
and `e2e` use the client; `apps/widget` imports its types only.

### 8. The spec lint (`lintSpec` from `@helpdesk/api-spec/rules`)

Reads plain OpenAPI, so it checks what clients see. Rules: an `operationId`; problem responses
(a 4xx and `default`, all `application/problem+json` with the shared schema); cursor pagination
on lists; `Idempotency-Key` on unsafe methods; `If-Match` and 412 on `PATCH /tickets/{id}`;
snake_case properties and parameters; the public list. Each problem names `<METHOD> <path>` and
the `operationId`.

**Folder name.** The story puts the spec lint in `src/rules`. `repo-structure.md` had that folder
for the rule-builder's condition and action JSON. The lint keeps `src/rules`; the condition and
action schemas are wire schemas and go in `src/schemas/` (`rule-conditions.schema.ts`,
`rule-actions.schema.ts`) when RUL-01 writes them. `repo-structure.md` is updated in this PR.

### 9. How to add a resource (backend-dev's brief)

Copy `tickets.schema.ts` (full resource), `comments.schema.ts` (nested resource) or
`ticket-events.schema.ts` (read-only list). Do not edit the exemplars, `conventions.ts`,
`operation.ts`, `registry.ts`, or anything in `src/generate`, `src/rules`, `src/fastify`,
`src/events`.

1. Create `src/schemas/<resource>.schema.ts` (plural, kebab-case, for example
   `organizations.schema.ts`). Start with the header comment: resource, PRD section 15, story.
2. Write the record with `named('<Singular>', z.object({...}))`. Use `Uuid` and `Timestamp` from
   `conventions.ts`. Fields are snake_case and match the column names in `packages/db`.
3. Write each request body with `named('<Verb><Noun>Request', z.strictObject({...}))`. Every
   nested object is `z.strictObject` too. Give every string a `max`, every array a `max`.
4. Write each response with `named(...)`: one record as `{ <singular>: Record }`; a list as
   `listResponse('<plural>', Record, { users: SideloadedUser })`.
5. Declare each operation from the PRD section 15 table with `defineOperation` and export
   `<resource>Operations = [...] as const`. Add `...<resource>Operations` to
   `src/schemas/operations.ts`.
6. For each operation set: `access` with the capability from PRD section 17 (if no row fits,
   stop and ask; do not invent one); `query: listQuery(...)` on lists; `headers: unsafeHeaders`
   on POST, PUT, PATCH, DELETE; `errors` for 409, 422 or others the story names.
7. A public operation: set `access: { kind: 'public' }` and add its entry to the public list
   **only** if the story's Definitions name it. Otherwise stop and ask.
8. Run `pnpm --filter @helpdesk/api-spec generate` and commit `openapi.json` and
   `src/client/api-client.ts` with the schema change. If it prints `spec lint:` lines or throws,
   fix the schema it names; never edit the generated files or the lint.
9. Run `pnpm --filter @helpdesk/api-spec test` and `typecheck`.
10. Two resources reuse lists from `src/events/event-payloads.ts` (import them, never retype
    them): a webhook's `events` items are `WebhookEventType`; an audit event's `area` is
    `z.enum(AUDIT_AREAS)` and its `action` filter is one of the keys of `auditActions`.

### 10. Event catalogue and webhook envelope (PRD section 15, INT-01)

The events live in `src/events/event-payloads.ts` (`@helpdesk/api-spec/events`):
`OUTBOX_EVENT_TYPES` (the 20 names), `outboxEventSchemas` (one closed payload schema each) and
`webhookEnvelopeSchema(type)`. A use case calls `enqueueOutboxEvent(tx, { type, payload })`
(ADR 0006) once for **each** row below that applies to the step, so one PATCH that solves and
reassigns a ticket raises `ticket.updated`, `ticket.status_changed`, `ticket.solved` and
`ticket.assigned`. The relay dead-letters a type or payload that is not in this file.

| Event | Raised when | Payload keys | Webhook |
| --- | --- | --- | --- |
| `ticket.created` | a ticket is created (history step 1) | `ticket_id`, `ticket_event_seq` | yes |
| `ticket.updated` | a later step changed at least one field | those two, `changes` (the step's history payload; text fields appear without values) | yes |
| `ticket.comment_added` | a step added a comment | those two, `comment_id`, `public` | yes |
| `ticket.status_changed` | the status changed | those two, `from`, `to` | yes |
| `ticket.assigned` | the assignee or the group changed, including to nobody | those two, `assignee_id`, `group_id`, `previous_assignee_id`, `previous_group_id` | yes |
| `ticket.solved` | the status became `solved` | those two | yes |
| `ticket.reopened` | the status went from `solved` back to `open` | those two | yes |
| `sla.warning` | a clock reached 75% of its target (SLA-01) | `ticket_id`, `timer_id`, `metric`, `due_at` | yes |
| `sla.breached` | a clock passed its target | those four, `breached_at` | yes |
| `chat.started` | a visitor started a chat | `chat_session_id`, `ticket_id` | yes |
| `chat.agent_joined` | an agent accepted or was transferred the chat | those two, `agent_id` | yes |
| `chat.message_created` | a chat message was saved | those two, `comment_id`, `chat_seq` | **never** |
| `chat.ended` | the chat closed | those two, `state` (`ended` or `visitor_left`) | yes |
| `user.created` | a user row was created | `user_id`, `role` | yes |
| `user.updated` | a profile field changed (not presence) | `user_id`, `changed_fields` (names only) | yes |
| `user.erased` | the erasure job finished (PRV-02a) | `user_id` | yes |
| `organization.created` | an organisation was created | `organization_id` | yes |
| `organization.updated` | an organisation or its domains changed | `organization_id`, `changed_fields` (names only) | yes |
| `kb.article_published` | a revision was published | `article_id`, `revision_id` | yes |
| `webhook.disabled` | 50 deliveries in a row failed (INT-01b) | `webhook_id`, `reason`, `failure_count` | yes |

- **Webhooks receive every event except `chat.message_created`** (too chatty; a V1 option).
  `WebhookEventType` is that list: `webhook.events` and the `/webhooks` request schemas must use
  it, so subscribing to `chat.message_created` is a 400. The delivery job also skips it.
- **Envelope.** A delivery is a JSON POST of `{ id, type, created_at, tenant_id, data }`: `id` is
  the `outbox_event.id` (also sent as `X-Helpdesk-Event-Id`, the same on redelivery), `type` is the
  event name, `created_at` is `outbox_event.created_at`, `data` is the stored payload, unchanged.
  Signature: `X-Helpdesk-Signature: t=<unix>,v1=<hex HMAC-SHA256 of "t.body">`, 5-minute replay
  window. Receivers must ignore keys they do not know: new keys are additive changes.
- `data` is thin, so a receiver learns that ticket X was solved, not its subject. The MVP has no
  API keys (V1), so a receiver cannot yet fetch the rest. Whether INT-01b adds the current record
  next to `data` is G0 question 13; either answer leaves `data` and the stored payloads as they are.

### 11. What is stored about an event (`src/events/`, ADR 0006 and 0007)

- **Closed payloads.** `eventPayloadSchemas` holds the `ticket_event.payload` schema and the 20
  outbox schemas. Every object is `z.strictObject`; every string is an enum, a literal, a UUID or a
  timestamp. No name, address, subject, tag or message can be written, because no key accepts one.
- **`ticket_event.payload`** is `{ changes: [...] }`, one entry per changed field, told apart by
  `field`. Fields whose values are IDs, enum values or timestamps carry `from` and `to` (`status`,
  `priority`, `type`, `due_at`, `requester_id`, `assignee_id`, `group_id`, `organization_id`,
  `cc` as user IDs). Text fields carry no value: `{ field: 'subject' }`, `{ field: 'tags' }`,
  `{ field: 'custom_field', field_id }`.
- **`ticket_event.free_text`** (`freeTextSchema`) holds those values:
  `{ subject: { from, to }, tags: { from, to }, custom_fields: { <field_id>: { from, to } } }`.
  **Every custom field value goes here, whatever the field's type**: a workspace decides what a
  field means, so an integer can be a customer number. Erasure sets the column to NULL (ADR 0006).
- **`GET /tickets/{id}/events`** builds each `TicketChange` from both: `field` is the payload's
  `field` (`custom_field:<field_id>` for a custom field); `from` and `to` come from the payload,
  or from `free_text` for a text field, and are null once `redacted_at` is set.
- **`TICKET_FIELD_HISTORY`** classifies every field of the `Ticket` record as `payload`,
  `free_text` or `not_recorded`. A field added to `Ticket` and not classified is a type error.
- **`auditActions`** is the ADR 0007 list: each action as `thing.verb` with its `area` and the keys
  `recordAuditEvent` keeps in `before`, `after` and `details`. Any other key is dropped; an action
  not on the list cannot be recorded. A webhook address is `url_origin` only. The list lives here,
  next to the other stored-event shapes, not in `packages/domain` as ADR 0007 first said.
- **To add** a history field, an event or an audit action: edit `event-payloads.ts` in a PR with
  the `security` label, following the header comment of that file. When unsure whether a value is
  text, it is `free_text`: text can move into the payload later; a payload row can never be cleaned.

## Consequences

- **Forecast.** Prevents endpoints that disagree on pagination, errors, naming or auth, and a
  public endpoint nobody decided to make public. Cost to change: tools are cheap (two files
  each); the operation model is expensive after P1; the wire format is a one-way door at launch.
- apps/api has no hand-written route schemas; `docs/architecture/templates/api-route.md` is
  updated to the `registerContract` shape.
- `fastify`, `fastify-type-provider-zod` and `zod` are dependencies of `@helpdesk/api-spec`.
  apps/api must use the same `fastify` range (a pnpm catalog entry when devops adds one).
- The capability list lives in `api-spec` until IAM-05 moves it to
  `packages/domain/src/permissions` and re-exports it here; the names must not change.
- **Stored payloads are erasure-safe by construction.** `ticket_event.payload` and
  `outbox_event.payload` cannot be edited (ADR 0006), and their schemas have no key that accepts
  free text, so erasure (PRV-02) never has to reach them: blanking `free_text` is enough. The cost:
  history of an erased person's tickets shows that a subject, tag or custom field changed, not to
  what; and a webhook says what happened, not the record's content.
- **G4 cloud move:** nothing here blocks it. The contract has no host, disk or process state;
  server URLs are variables.

## How it is tested (fitness checks)

| Check | Where | Fails when |
| --- | --- | --- |
| Valid OpenAPI 3.1 | `src/generate/openapi-document.test.ts` (`@apidevtools/swagger-parser`) | the document breaks the official schema |
| Drift | same file | `openapi.json` differs from the contract; the message names the file and the command |
| Same schemas validate | `src/fastify/contract-validation.integration.test.ts` | a bad body is not a 400 problem naming the field |
| Conventions and public list | `src/rules/lint-spec.test.ts` over fixtures and the committed document | any rule in section 8 is broken |
| Client compiles | `src/generate/client.test.ts` (`tsc`, TypeScript 7, strict) | the client has a type error |
| Capability named | `tsc` | `access` names a capability outside the section 17 list |
| Strict requests, snake_case paths, unique IDs, stale public entries, unsupported client keywords | the generator throws, so the drift test and `generate` fail | any of them is broken |
| No free text in a stored payload | `src/events/event-payloads.test.ts` walks every schema in `eventPayloadSchemas` | a payload has a free string or an object that accepts unknown keys |
| Every ticket field classified; every event name has a schema | `tsc` (`TICKET_FIELD_HISTORY`, `outboxEventSchemas`) | a `Ticket` field or an event name is added without one |
| Audit actions are an allowlist | same test file | an action is not `thing.verb`, a key is not snake_case, or a key names a secret, token, password or reset link |

Follow-up checks owned by later stories: TEN-01 adds an apps/api test that every contract
operation has a route and no route exists outside the contract; IAM-05 tests the public list;
the outbox helper story tests that `enqueueOutboxEvent` and `appendTicketEvent` refuse a payload
that fails its schema; the first IAM story with `recordAuditEvent` tests that it keeps only the
listed keys and throws on an unlisted action (ADR 0007).

## Revisit when

- `openapi-typescript` or an equal runs on TypeScript 7 without a second compiler: replace our
  client type converter.
- The document builder needs a third fix for OpenAPI validity, or we need callbacks, `oneOf`
  discriminators or multipart bodies it cannot express: move to `zod-openapi`.
- `fastify-type-provider-zod` lags a Zod or Fastify major by more than a month.

## Questions Mohsin checks at G0

1. Do you accept our own document builder (on Zod's schema conversion) and our own client
   generator, over an OpenAPI library? The maintained client generators cannot run on TypeScript 7.
2. Do you accept that Better Auth's own HTTP handler is never mounted, and every auth route is a
   contract operation that calls Better Auth's server API? The spike did not prove this.
3. The public list names "sign-in, signup and password reset". I read that as also covering the
   TOTP step of sign-in (`POST /auth/sign_in/two_factor`) and workspace creation
   (`POST /workspaces`, on the apex domain). Both are on the list. Confirm or remove.
4. Signing in with an already linked Google or Apple identity needs a callback with no session,
   and the list does not name one. Is linked-identity sign-in in the MVP? If yes, add
   `GET /auth/callback/{provider}` to the list (protection: OAuth state and PKCE).
5. The list says widget bootstrap is protected by the visitor token, but bootstrap is what issues
   that token. Recommendation: bootstrap is `rate_limit` plus the widget key and origin check;
   only widget chat is `visitor_token`.
6. Side-loads are summaries (`id`, `name`, `role`), not full records. Accept?
7. `Idempotency-Key` is accepted on every unsafe operation, but responses of public and Better
   Auth operations are never stored or replayed. Accept?
8. `If-Match` is required only on `PATCH /tickets/{id}` (428 when missing); users, organisations
   and settings are last-write-wins in the MVP. Accept? And the ETag source: the ticket's highest
   event `seq` (recommended) or `updated_at` as PRD section 15 words it?
9. `src/rules` holds the spec lint, and the rule-builder's condition and action schemas move to
   `src/schemas/`. Accept the change to `repo-structure.md`?
10. Problem `type` values are URNs (`urn:helpdesk:problem:validation_failed`) until a domain
    exists. Accept, knowing integrators will branch on them?
11. PRD section 17 gives end users `ticket.read` on their own tickets, but the `Ticket` record
    holds staff fields (tags, assignee, group, every custom field). Recommendation: add a
    `/requests` resource to PRD section 15 (Zendesk's name) with a customer-safe record, built
    with the portal stories, and keep `/tickets` for staff. Until you decide, the exemplars
    describe the staff view only.
12. Every custom field value is kept in `free_text`, so erasing a person also removes the old
    and new values of drop-downs, checkboxes and numbers from that ticket's history (the history
    still shows which field changed and when). Recommended, because a payload row can never be
    cleaned and a workspace can put anything in a field. Accept, or keep non-text types in the
    payload?
13. A webhook body carries IDs and enum values only, and the MVP has no API keys for a receiver to
    fetch the rest (V1). Options: (a) thin only in the MVP; (b) INT-01b adds the current record
    (`ticket`, `user` or `organization`, as the API returns it at delivery time) next to `data`,
    never stored in the outbox. Recommendation: (b), decided before INT-01b; it matches ADR 0006
    question 4 and is an additive change to the envelope.
14. The audit action list lives in `packages/api-spec/src/events/` (this story's rule), not in
    `packages/domain/src/audit/` as ADR 0007 first said. ADR 0007 is updated. Accept?
15. The audit list holds the nine ADR 0007 actions plus ten the PRD names (two-factor disabled and
    reset, recovery codes, identity unlinked, trigger created and deleted, webhook created,
    updated and deleted, the retention run). Automations, macros, views, SLA policy and settings
    changes are added by their own stories. Is that the right starting list?
