Issue: #113

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: M
Persona: Priya (owner)
Journey step: enabler (history behind J4.5 and J5.3)
PRD refs: BUILD-PLAN P0 step 1, PRD sections 14 and 18, PRV-04 (SEC-01, PRIV-01, OBS-04, OPS-02)
Owner agent: architect
Lanes: architect
Security review: yes

## Story

As Priya, I want the ticket history, the outbox for side effects and the audit log designed before any feature writes to them, so that every change can be traced, nothing is lost or sent twice, and I can show regulators what happened.

## Context

Split from ARCH-01 (#11) by SPIDR (data): event log, outbox and audit design. ARCH-01a (#11) owns tenancy, RLS and the schema. Inputs: PRD sections 14 (data model) and 18 (NFRs), PRV-04 audit design (built in P6, designed now), and CLAUDE.md "every ticket change is a ticket_event with source; side effects go through the outbox". Reviewed at gate G0. The "Decisions are recorded" scenario is ARCH-01's, with its ADR list divided between the two stories; every other line is verbatim.

## Acceptance criteria

```gherkin
@ARCH-01b @api @security
Scenario Outline: History and audit are append-only
  Given a row in <table>
  When the application role tries to <change> it
  Then the database refuses

  Examples:
    | table        | change |
    | ticket_event | update |
    | ticket_event | delete |
    | audit_event  | update |
    | audit_event  | delete |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| ticket_event.source | agent, rule:trigger:<id>, automation:<id>, macro:<id>, ai, api, system (CLAUDE.md) |
| Audit retention | 400 days (PRV-04) |
| The application role | `ROLES.api` and `ROLES.worker` from `@helpdesk/db/roles` (ARCH-01a); the test runs every example as each of them |
| A row in <table> | a row for tenant A from `seedTwoTenants()`, read back as the same role in tenant A's context before the change is tried, so the test cannot pass because the row is invisible |
| The database refuses | the statement raises Postgres error `42501` (insufficient privilege). Zero rows affected does not count as refusing, and the row is unchanged afterwards |
| The outbox table | `outbox_event` (PRD section 14). Not append-only: the worker marks rows sent, so it is outside the scenario |
| Design questions | #110 questions 1 and 3, answered in docs/architecture/design-questions.md (not acceptance criteria) |

## Checkable rules

- [ ] Migrations are expand-and-contract and reversible, or explicitly marked (OPS-02) (checked by: review)
- [ ] `ticket_event`, `audit_event` and the outbox table follow ARCH-01a's tenancy rules (tenant_id, RLS forced, covered by the generated leak test) (checked by: review)
- [ ] The three tables are in `TENANT_TABLES` and have tenant A and B rows in `seedTwoTenants()`, so `lintRls()`, the leak test and the table-list test cover them. The leak test's update-and-delete check, and its move-to-another-tenant check, accept error `42501` as a refusal for the tables in `APPEND_ONLY_TABLES` only; nothing else in those tests changes (Mohsin, 9 Dec 2026, both approved) (checked by: CI)
- [ ] The application roles keep INSERT and SELECT on `ticket_event` and `audit_event` and have no UPDATE, DELETE or TRUNCATE privilege on them (checked by: review and the scenario's positive control)
- [ ] The ADR names how erasure (PRV-02) changes `ticket_event` rows without UPDATE or DELETE grants on the app roles: a dedicated SECURITY DEFINER function with a fixed `search_path`, or a separate role; never BYPASSRLS (checked by: security review)
- [ ] The outbox ADR states delivery semantics (at least once, consumer idempotency key), how the worker claims rows (`FOR UPDATE SKIP LOCKED` or equivalent) and that every outbox row carries `tenant_id` so the worker sets `app.tenant_id` before acting (checked by: review)
- [ ] `docs/architecture/` has an event-flow diagram: ticket change, `ticket_event`, outbox, worker, side effect (checked by: review)
- [ ] Each ADR ends with the questions Mohsin checks at G0 (the orchestrator copies them into `docs/gates/G0-architecture.md`) (checked by: review)
- [ ] docs/adr holds one ADR each for the ticket event log and outbox, and the audit log; each lists at least two options, the decision, its consequences and how it is tested (checked by: Mohsin at G0)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer | the failing tests; then the leak-test change for append-only tables and a catalog test that the app roles hold no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER privilege (table or column level) on `ticket_event` and `audit_event` | History and audit are append-only (the tests) | `packages/db/src/**/*.integration.test.ts`, `packages/db/src/__fixtures__/**`, `docs/stories/ARCH-01b.md` |
| architect | ADRs 0006 (ticket event log and outbox) and 0007 (audit log), the event-flow diagram, design answers, then the schema and migrations | History and audit are append-only | `docs/adr/**`, `docs/architecture/**`, and in `packages/db`: `migrations/**` (new migrations only, from `0012`; never edit `0001` to `0011`), `src/schema/**`, `src/tables.ts`, `src/seed.ts`. Not test files or `src/__fixtures__/**` (test-engineer), not other workspaces. |

## Interfaces

- `packages/db` schema and migrations for `ticket_event`, `audit_event` and the outbox; ADRs in `docs/adr/`. `ticket_event.source` values from CLAUDE.md (`agent`, `rule:trigger:<id>`, `automation:<id>`, `macro:<id>`, `ai`, `api`, `system`). PRV-04 retention: 400 days. Architect lane in P0 only.
Also answer these questions from Mohsin's design review (#110) in `docs/architecture/design-questions.md`. They are not acceptance criteria; keep each answer short:
1. Audit log filters: besides Area (Team, Settings, Data...), what should the audit log filter by (actor, action type, object, date range, IP)? What does this audit design make cheap to query?
3. Reports: which metrics can be computed reliably from the ticket_event log (first reply, resolution, SLA breaches, CSAT, chat wait)?
- **Tables:** `ticket_event`, `outbox_event`, `audit_event` (PRD section 14), following ADR 0002 (composite keys with `tenant_id`, the exact policy text, FORCE RLS). **Endpoints, socket events, jobs and webhooks:** none built here. **ADRs to read:** 0001, 0002, 0003, 0004, 0005. **ADRs to write:** 0006 ticket event log and outbox; 0007 audit log.
- **Test interface:** the test uses `migrate`, `ROLES`, `TENANT_TABLES` and `seedTwoTenants` from ARCH-01a's `@helpdesk/db` entry points, plus one new export: `APPEND_ONLY_TABLES: readonly string[]` from `@helpdesk/db/tables` (`['ticket_event', 'audit_event']`), which the architect adds. Test file: `packages/db/src/append-only.integration.test.ts`.
- **Repo structure** (approved 9 Dec 2026, `docs/architecture/repo-structure.md` section 8): the ADR places the `ticket_event` and outbox helpers in `packages/services/src/events/` and `packages/services/src/outbox/`, and the event payload schemas in `packages/api-spec/src/events/`. This story designs them and builds only the schema and migrations; the helpers are built by backend-dev in a later story, and the payload schemas are written into `api-spec` by ARCH-02a (#12).

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: "History and audit are append-only"

## Test approach

- Design story: most acceptance is in the Checkable rules, reviewed at G0. @api is a Testcontainers integration test (Postgres 18, as ARCH-01a), one test per example per role.
- Positive control in the same file: each role in tenant A's context can INSERT into `ticket_event` and `audit_event`, so a refusal is about the change, not a missing grant.
- Each refusal asserts error code `42501`, then re-reads the row and checks it is unchanged.
- The existing ARCH-01a tests (`lintRls`, leak test, table lists) must keep passing with the three new tables. The only edits: the leak test's update-and-delete loop, and the test "tenant B cannot move its own row to tenant A by updating tenant_id", accept `42501` for `APPEND_ONLY_TABLES` (one savepoint per statement), because privilege is checked before any row is matched (Mohsin approved both, 9 Dec 2026).
- A catalog test checks the app roles hold no UPDATE, DELETE, TRUNCATE, REFERENCES or TRIGGER privilege, table or column level, on the append-only tables.
- Fixtures and seed data: synthetic people only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** SEC-01, PRIV-01, OBS-04, OPS-02
**Out of scope:** feature endpoints; UI; the PRV-04 audit viewer and export (P6)
**Depends on:** ARCH-01a (#11) (tenant tables, RLS pattern and migration lint)
**Open questions:** none blocking. ARCH-01a security-review requirements are folded in above (comment on this issue, 9 Dec 2026).
**Docs impact:** `docs/adr/` and `docs/architecture/`
**Test mapping:** in `packages/db/src/append-only.integration.test.ts`, run once as `ROLES.api` and once as `ROLES.worker` (describe "@ARCH-01b History and audit are append-only (<api|worker> role)"):
- ticket_event / update: "@ARCH-01b the database refuses update on ticket_event with 42501 and the row is unchanged"
- ticket_event / delete: "@ARCH-01b the database refuses delete on ticket_event with 42501 and the row is unchanged"
- audit_event / update: "@ARCH-01b the database refuses update on audit_event with 42501 and the row is unchanged"
- audit_event / delete: "@ARCH-01b the database refuses delete on audit_event with 42501 and the row is unchanged"
- Positive control: "@ARCH-01b positive control: can INSERT into <ticket_event|audit_event> in its own tenant"
- Catalog privileges (describe "@ARCH-01b App role privileges on append-only tables (<api|worker> role)"): "the append-only list is exactly ticket_event and audit_event"; "holds no table-level <UPDATE|DELETE|TRUNCATE|REFERENCES|TRIGGER> privilege on any append-only table"; "holds no column-level UPDATE privilege on any append-only table"; "holds no column-level REFERENCES privilege on any append-only table"; "still holds SELECT and INSERT on every append-only table"
- Leak test change, `packages/db/src/tenant-isolation.integration.test.ts`: "@ARCH-01a tenant B cannot update or delete tenant A rows" accepts 42501 or zero rows for `APPEND_ONLY_TABLES` only (one savepoint per statement) and checks tenant A's rows are unchanged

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
- Leak test change, `packages/db/src/tenant-isolation.integration.test.ts`: "@ARCH-01a tenant B cannot move its own row to tenant A by updating tenant_id" accepts 42501 or the RLS error for `APPEND_ONLY_TABLES` only (one savepoint per statement) and checks tenant B's row is unchanged; other tables keep `/row-level security/`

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
