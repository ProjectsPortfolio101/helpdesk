Issue: #112

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: S
Persona: Priya (owner)
Journey step: enabler (sign-in for J1.1, J2.7 and J3.1)
PRD refs: BUILD-PLAN P0 step 1, ADR 0001, PRD section 18 (SEC-03, SEC-08)
Owner agent: architect
Lanes: architect
Security review: yes

## Story

As Priya, I want the sign-in approach proven before any account feature is built, so that customers and agents of different companies can never reach each other's accounts and we do not rebuild auth later.

## Context

Split from ARCH-02 (#12) by SPIDR (spike): ARCH-02 had 11 scenarios, over the limit of 8. ADR 0001 adopts Better Auth subject to this spike before G0. The decision feeds ARCH-02a (public auth routes in the contract), ARCH-02b (socket handshake auth), TEN-01 and every IAM story, so it runs early, alongside ARCH-01a. Scenarios moved verbatim from ARCH-02.

## Acceptance criteria

```gherkin
@ARCH-02c @api @security
Scenario: Auth spike proves per-tenant customer accounts
  Given Better Auth 1.7 with the Drizzle adapter in a time-boxed spike (half a day)
  When the same email address signs up as a customer of tenant A and of tenant B
  Then they are two separate accounts, and a session for one cannot read or act on the other, under RLS

@ARCH-02c @api @security
Scenario: Agent sign-in with TOTP
  Given an agent with an organisation membership and TOTP enrolled in the spike
  When the agent signs in with password and a valid TOTP code
  Then a session is created for that organisation only

@ARCH-02c @api @security
Scenario: Linking a Google account needs a signed-in session
  Given a customer with an email address that matches a Google account
  When a Google sign-in arrives without an authenticated session
  Then no link is made, because links are keyed on the provider subject from an authenticated session, never by email match
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Time box | half a day of agent work; if it runs out, the ADR records the fallback and what was not proven |
| A session for one cannot read or act on the other | with tenant B's customer session, reading or updating tenant A's customer row (same email) returns nothing and changes nothing, enforced by an RLS policy on `app.tenant_id`, not by an application filter |
| A session for that organisation only | the session names tenant A's organisation, and using it against tenant B reads nothing |
| A Google sign-in arrives | a simulated OAuth/OIDC callback from a local mock provider carrying a provider subject and an email; no real Google account or network call |

## Checkable rules

- [ ] The ADR records what the spike ran and its test output for each scenario above, because the spike code is removed before merge (checked by: review)
- [ ] The ADR states how the chosen approach meets SEC-03 (argon2id, encrypted TOTP secrets, hashed session tokens) (checked by: review)
- [ ] When the spike ends, docs/adr has an ADR choosing Better Auth, or the fallback (Arctic, otplib, argon2id, sessions in Postgres) with the reason (checked by: Mohsin at G0)
- [ ] The spike code is removed from the branch before merge (checked by: code review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| architect | ADRs, diagrams and the schema or contract | Auth spike proves per-tenant customer accounts; Agent sign-in with TOTP; Linking a Google account needs a signed-in session | `docs/adr/**`, `docs/architecture/**`, `spikes/auth/**` except test files (all removed before merge except the ADR) |

## Interfaces

- Stack and the fallback list: `docs/adr/0001-tech-stack.md`. Spike in `spikes/auth/` on the branch only (Better Auth 1.7, Drizzle adapter, Postgres 18 via Testcontainers). Next ADR number in `docs/adr/`. Time box: half a day of agent work; if it runs out, record the fallback with what was not proven.
- **The spike is its own throwaway project.** `spikes/auth/` has its own `package.json`. It is not a workspace: install it with `pnpm install --ignore-workspace` inside `spikes/auth/`. It never touches `pnpm-workspace.yaml`, the root `package.json` or the root `pnpm-lock.yaml`. Any spike dependency goes in its own `package.json`.
- **Test interface.** Test-engineer writes against this first and the architect implements it. A change goes through the orchestrator. `spikes/auth/harness.ts` exports `startSpike(): Promise<Spike>`, which starts Postgres 18 with Testcontainers and applies the spike's own schema with RLS on `app.tenant_id`. Tenant A and tenant B are created; `tenant` is `'A' | 'B'`.
  - `stop(): Promise<void>`
  - `organisationId(tenant): string`
  - `signUpCustomer(tenant, email, password): Promise<{ userId: string; sessionToken: string }>`
  - `readCustomerAs(sessionToken, userId): Promise<Record<string, unknown> | null>`. Reads under RLS, with the tenant taken from the session.
  - `updateCustomerAs(sessionToken, userId, patch: { name: string }): Promise<number>`. Returns the rows changed, under RLS.
  - `createAgent(tenant, email, password): Promise<{ userId: string }>`. Gives the agent a membership in the tenant's organisation, with TOTP enrolled.
  - `totpNow(userId): string`. The current valid code, computed from the stored (encrypted) secret, for the test only.
  - `signInAgent(tenant, email, password, totpCode): Promise<{ sessionToken: string; organisationId: string } | { error: string }>`
  - `googleCallback(input: { subject: string; email: string; sessionToken?: string }): Promise<{ linked: boolean }>`. Drives the mock provider callback.
  - `linkedAccounts(userId): Promise<{ provider: string; subject: string }[]>`
- **Tables:** spike-only tables inside `spikes/auth/`. No `packages/db` tables; the production auth schema waits for this decision.
- **Endpoints, socket events, ticket events, jobs and webhooks:** none in the product.

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: "Auth spike proves per-tenant customer accounts"; "Agent sign-in with TOTP"; "Linking a Google account needs a signed-in session"

## Test approach

- @api here is a Testcontainers integration test inside spikes/auth/, run on the branch; the ADR records its output.
- Tests: `spikes/auth/*.integration.test.ts` (Vitest + Testcontainers, Postgres 18 image pinned), run with `pnpm --dir spikes/auth test` after the spike's own install. Each scenario's test also checks the positive case so it cannot pass vacuously. Per-tenant accounts: each customer reads and updates their own row. Linking: a callback with tenant A's customer session links by provider subject.
- **Evidence survives deletion.**
  1. The architect runs the tests and records in the ADR the full output and the commit SHA where `spikes/auth/` last exists (pushed).
  2. Then a final commit removes `spikes/auth/`.
  3. QA (Mode 2) checks out that SHA and reruns the tests, then confirms the PR head has no `spikes/` folder.
- CI on the PR: `verify` may be red while the spike is on the branch. It must be green at the final head, which has no spike.
- Fixtures and seed data: synthetic people only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** SEC-03, SEC-08
**Out of scope:** production auth code (TEN-01, IAM-01, IAM-02, IAM-07); the API contract (ARCH-02a)
**Depends on:** INFRA-01 (#9) (the skeleton and `verify` CI the spike's tests run on). Independent of ARCH-01a: the spike uses its own throwaway schema and RLS policy in `spikes/auth/`.
**Open questions:** none blocking. If Better Auth 1.7 is younger than the 7-day `minimumReleaseAge` the root project uses, say so in the ADR (the spike is outside the workspace, but the production decision must respect it).
**Docs impact:** `docs/adr/` and `docs/architecture/`
**Test mapping:** all in `spikes/auth/auth-spike.integration.test.ts`. "Auth spike proves per-tenant customer accounts" -> `@ARCH-02c same email in tenant A and B gives two accounts, and neither session reaches the other under RLS`; "Agent sign-in with TOTP" -> `@ARCH-02c a valid password and TOTP code creates a session for the agent organisation only` (plus `a wrong TOTP code or wrong password creates no session`); "Linking a Google account needs a signed-in session" -> `@ARCH-02c a Google callback without a session links nothing, even when the email matches` (plus `a link is keyed on the session user, not on the email in the callback`).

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


---
_Generated by [Claude Code](https://claude.ai/code)_

