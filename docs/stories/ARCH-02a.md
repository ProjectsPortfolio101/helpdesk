Issue: #12

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: L
Persona: tenant developer
Journey step: enabler (every API call in every journey)
PRD refs: BUILD-PLAN P0 step 1, PRD sections 15 and 17 (SEC-06, SEC-08)
Owner agent: architect
Lanes: architect, backend-dev
Security review: yes

## Story

As a tenant developer, I want a published API contract before features are built, so that every endpoint behaves the same way and I can integrate without surprises.

## Context

BUILD-PLAN P0 step 1. Input: PRD section 15 (API design). Reviewed at gate G0. Split from ARCH-02 by SPIDR because it had 11 scenarios (limit 8): this story is the REST contract; ARCH-02b (#114) is the real-time design; ARCH-02c (#112) is the auth spike. Scenarios moved verbatim; only "ARCH-02" in the first scenario now reads "ARCH-02a". ADR 0001 makes Zod the source and `openapi.json` generated; PRD section 15 still says a hand-written `openapi.yaml` and is being corrected to match ADR 0001 (PRD PR, Mohsin). Folded in at the ready check (9 Dec 2026): the event payload schemas from ARCH-01b (ADR 0006 section 7) and the ARCH-01b security review findings on payloads (comments on this issue). To keep the most expensive model on design, the architect builds the tooling, the rules and three exemplar resources; backend-dev writes the remaining MVP resources by following them.

## Acceptance criteria

```gherkin
@ARCH-02a @unit
Scenario: OpenAPI is generated from the contract, never hand-written
  Given the Zod 4 schemas in packages/api-spec
  When pnpm --filter @helpdesk/api-spec generate runs
  Then it writes a valid OpenAPI 3.1 document to packages/api-spec/openapi.json, which is committed

@ARCH-02a @unit
Scenario: Contract drift fails CI
  Given a Zod schema change without a regenerated openapi.json
  When CI runs
  Then "verify" fails naming the out-of-date document

@ARCH-02a @api
Scenario: The same schemas validate requests
  Given a request whose body breaks the Zod schema
  When it reaches a Fastify route built from the contract
  Then the api returns a 400 RFC 9457 problem naming the invalid field

@ARCH-02a @unit
Scenario Outline: Conventions are enforced by lint
  Given an operation in the OpenAPI document that <breaks>
  When the spec lint runs in CI
  Then it fails naming the operation

  Examples:
    | breaks                                          |
    | has no RFC 9457 error responses                 |
    | lists without cursor pagination                 |
    | is unsafe without an Idempotency-Key header     |
    | updates a ticket without If-Match               |
    | has a property that is not snake_case           |

@ARCH-02a @unit @security
Scenario: Unauthenticated access is explicit
  Given an operation that requires no session and is not on the named public list
  When the spec lint runs
  Then it fails naming the operation

@ARCH-02a @unit
Scenario: Generated client builds
  Given the contract in packages/api-spec
  When the typed client is generated from it
  Then it compiles under TypeScript 7 strict with no errors
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Named public list | the operations that need no session, each with what protects it instead: sign-in, signup and password reset (rate limit); invite acceptance (one-time invite token); help centre read, search and article feedback (rate limit); web form submit and its suggested answers (rate limit and spam checks); widget bootstrap and widget chat (visitor token); inbound email webhook (provider signature); `/healthz` and `/readyz` (return no data). The list lives in `packages/api-spec` and is the single source IAM-05 (#23) tests against. Extended by Mohsin on 9 Dec 2026 |
| Unsafe request | POST, PUT, PATCH or DELETE |
| Valid OpenAPI 3.1 document | passes validation against the official OpenAPI 3.1 schema; test-engineer picks the validator and names it in the PR (CLAUDE.md rule 9) |
| Contract drift fails CI | a unit test in `packages/api-spec` regenerates the document in memory and compares it with the committed `openapi.json`; it runs in `pnpm verify` (unit step) and CI. Its failure message names `packages/api-spec/openapi.json` and says to run the generate command |
| A Fastify route built from the contract | a route registered from a contract operation through the adapter in `packages/api-spec/src/fastify/` with the Fastify Zod type provider the ADR picks, on a Fastify instance created in the test |
| A 400 RFC 9457 problem naming the invalid field | status 400, `content-type: application/problem+json`, body `{ type, title, status, detail, errors: [{ field, code, message }] }` (PRD section 15), with `errors[].field` equal to the snake_case path of the invalid field |
| The spec lint | `lintSpec(document)` from `@helpdesk/api-spec/rules`, run by a unit test over the committed `openapi.json` and over one fixture document per example; it returns problems naming the operation (`<METHOD> <path>` and `operationId`) |
| RFC 9457 error responses | every operation declares at least one 4xx and the default error response with `application/problem+json` and the shared problem schema |
| Lists | a GET operation whose 200 response is a collection; cursor pagination means `page[size]` (max 100) and `page[after]` query parameters and `meta.has_more` and `links.next` in the response (PRD section 15) |
| Updates a ticket | `PATCH /tickets/{id}`; it must require the `If-Match` header and declare 412 |
| Not snake_case | any request or response property name that does not match `^[a-z][a-z0-9]*(_[a-z0-9]+)*$`; query parameter brackets such as `page[size]` are allowed |
| Requires no session | the operation declares no session security requirement |
| The typed client | generated into `packages/api-spec/src/client/` from the contract, and type-checked by `tsc --noEmit` with `@helpdesk/typescript-config` (strict) |
| Sign-in, signup and password reset | the Better Auth routes the api exposes (ADR 0005), described in the contract and marked as served by Better Auth, so the spec lint and IAM-05 see them |
| MVP resources | the Resources (MVP) table in PRD section 15 |

## Checkable rules

- [ ] Every operation on the named public list declares its non-session protection (signature, visitor token, invite token or rate limit); the spec lint fails one that declares none (checked by: review)
- [ ] Webhook event catalogue and payload envelope documented (PRD section 15, INT-01) (checked by: review)
- [ ] Contract-first rule as in CLAUDE.md and ADR 0001: Zod is the source; `openapi.json` is generated (checked by: review)
- [ ] packages/api-spec holds Zod 4 schemas for every MVP resource in PRD section 15, and each operation names its capability from the section 17 matrix (checked by: Mohsin at G0)
- [ ] The contract ADR (0008) names the Fastify Zod type provider and the OpenAPI generator, each with at least two options and why (checked by: Mohsin at G0)
- [ ] `packages/api-spec/src/events/` holds the `ticket_event` payload schemas, the `free_text` schema, a thin schema per outbox event (PRD section 15 Events; IDs and enums only) and the audit action list with each action's allowed keys (ADRs 0006 and 0007) (checked by: review)
- [ ] Every event payload schema is `.strict()` and holds only IDs, enums, numbers, booleans and timestamps; tags, CC addresses, names, emails and text custom fields go to `free_text`, never `payload`. A unit test walks every payload schema and fails on any free-text string field (ARCH-01b security review, findings 2 and D) (checked by: CI and security review)
- [ ] Each of the three exemplar resources (Tickets, Ticket events, Comments) shows every convention it uses: cursor pagination, `Idempotency-Key`, `If-Match` and 412, side-loading, RFC 9457 errors, the capability from section 17 (checked by: review)
- [ ] Dependencies added (Fastify, the type provider, the OpenAPI generator and validator) are named with the reason in the PR, with no high or critical advisories (checked by: CI audit and review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer | the failing tests and the spec-lint fixture documents | all (the tests) | `packages/api-spec/src/**/*.test.ts`, `packages/api-spec/src/**/*.integration.test.ts`, `packages/api-spec/src/__fixtures__/**`, `packages/api-spec/package.json` (devDependencies for test tools only), `docs/stories/ARCH-02a.md` |
| architect | ADR 0008 (contract), the generator, drift check support, spec lint, problem schema, Fastify adapter, generated client, event schemas, the named public list, and the exemplar resources Tickets, Ticket events and Comments | OpenAPI is generated from the contract, never hand-written; Contract drift fails CI; The same schemas validate requests; Conventions are enforced by lint; Unauthenticated access is explicit; Generated client builds | `docs/adr/**`, `docs/architecture/**`, `packages/api-spec/**` except test files and `src/__fixtures__/**` |
| backend-dev | Zod schemas for every other MVP resource in PRD section 15, following the exemplars; the regenerated `openapi.json` and client | none new; keeps every scenario passing with the full resource list | `packages/api-spec/src/schemas/**` (new resource files, plus one entry per resource in `src/schemas/operations.ts` as ADR 0008 recipe step 5 requires; not the exemplars), the named public list file (wherever the architect puts it) only to add an operation the list in Definitions already names, `packages/api-spec/openapi.json`, `packages/api-spec/src/client/**` (generated). Not `src/rules`, `src/generate`, `src/fastify`, `src/events` |

## Interfaces

- **ADR to write:** 0008 API contract. **ADRs to read:** 0001, 0002, 0003, 0005, 0006, 0007. **Tables, socket events, jobs:** none built. **Events:** PRD section 15 Events, schemas only. **Endpoints:** every operation in PRD section 15 Resources (MVP), described not implemented.
- `packages/api-spec` (Zod 4 schemas, generator script, generated `openapi.json`); ADRs in `docs/adr/`; diagrams in `docs/architecture/`. Stack: `docs/adr/0001-tech-stack.md`. Can run in parallel with ARCH-02b (no shared files).
- **Repo structure** (approved 9 Dec 2026, `docs/architecture/repo-structure.md` section 8): `packages/api-spec` is laid out as `src/schemas` (Zod resources), `src/rules` (spec lint), `src/events` (event payload schemas from ARCH-01b), `src/problems` (RFC 9457 errors), `src/client` (generated client) and `src/generate` (the OpenAPI generator), with the generated `openapi.json` at the package root. The ADR picks the Fastify Zod type provider.

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: "Unauthenticated access is explicit"

## Test approach

- @unit here is a Vitest test over the contract or the generated document, run in `pnpm verify`; @api is a Fastify integration test (no database needed: the route returns before any handler work).
- The spec-lint outline uses one small fixture document per example, each with exactly one broken operation, plus the committed `openapi.json`, which must lint clean.
- The public-list scenario uses a fixture operation with no session requirement that is not on the list; a second check asserts every operation on the list declares its protection.
- Fixtures and seed data: synthetic people only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** SEC-06, SEC-08
**Out of scope:** implementing endpoints or socket handlers (apps/api wiring is TEN-01 and later); V1 API keys and OAuth; the real-time design (ARCH-02b, #114); the auth spike (ARCH-02c, #112)
**Depends on:** ARCH-01a (#11) (resources follow the schema), ARCH-01b (#113) (webhook catalogue follows the event log), ARCH-02c (#112) (the auth decision fixes the sign-in, signup and password-reset operations)
**Open questions:** none blocking. PRD section 15's `openapi.yaml` sentence is corrected by a PRD PR; the story follows ADR 0001
**Docs impact:** `docs/adr/` and `docs/architecture/`
**Test mapping:** (all under `packages/api-spec/src/`) generated and valid, and drift (committed `openapi.json` and `src/client/api-client.ts` against an in-memory render; no test writes the committed files, guarded by `__fixtures__/committed-files-guard.*`): `generate/openapi-document.test.ts`; typed client builds (generated to a temp directory): `generate/client.test.ts`; client runtime: `client/client-runtime.test.ts`; generator refusals: `generate/contract-refusals.test.ts`; request and event-source bounds: `schemas/request-bounds.test.ts`; stream formatting: `fastify/event-stream.test.ts`; 428, `unrecognized_key`, response stripping, 500 and unknown operationId: `fastify/register-contract.integration.test.ts`; the `event-stream` lint rule is in `rules/lint-spec.test.ts`; same schemas validate requests: `fastify/contract-validation.integration.test.ts`; conventions outline (five Examples rows) and unauthenticated access is explicit: `rules/lint-spec.test.ts` (fixtures in `__fixtures__/spec-documents.fixture.ts`); event payload and audit-action rules: `events/event-payloads.test.ts` (walker fixtures in `__fixtures__/`). Security review fixes: customer self-service (`PATCH /users/me`, `user.update_self`, `PATCH /users/{id}` staff only): `schemas/user-self-service.test.ts`; webhook header values, duplicates and reserved names: `schemas/webhook-headers.test.ts`; problem bodies stripped to the declared schema (412, no declared schema, invalid declared body): `fastify/register-contract.integration.test.ts`.

## Definition of Ready (orchestrator ticks before assigning)

- [x] Story follows `docs/stories/TEMPLATE.md`, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed
- [x] Size is S, M or L with at most 8 scenarios; anything larger has been split
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked

