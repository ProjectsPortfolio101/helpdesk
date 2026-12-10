Issue: #114

Epic: ARCH Architecture · Phase: P0 (step 1, before gate G0) · Priority: MVP · Size: M
Persona: tenant developer
Journey step: enabler (chat in J2.4 to J2.6 and J3.4)
PRD refs: BUILD-PLAN P0 step 1, PRD section 16 (PERF-03, OBS-02, SEC-08)
Owner agent: architect
Lanes: architect
Security review: yes

## Story

As a tenant developer, I want the real-time design settled before chat is built, so that every chat message and event behaves the same way, arrives in order and once, and reaches only the people allowed to see it.

## Context

Split from ARCH-02 (#12) by SPIDR (interface): the Socket.IO design, separate from the REST contract (ARCH-02a). Input: PRD section 16 (real-time architecture). Reviewed at gate G0. Scenario and rule moved verbatim from ARCH-02.

## Acceptance criteria

```gherkin
# Design story: no runnable scenario. Acceptance is the Checkable rules, reviewed by Mohsin at G0.
# The tests these ADRs describe are written with CHT-04, CHT-05 and CHT-10 in P2.
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Realtime ADR set | rooms and authorisation, message sequencing and idempotency, presence, chat routing |
| Visitor token | 24-hour token rotated on resume, used to get a 15-minute visitor JWT (ADR 0008 section 15, G0 question 16; recommended, awaiting Mohsin) |
| Unverified requester | A requester created from what a chat visitor typed (name, optional email); never linked to an existing customer automatically; an agent can merge after confirming (G0, Mohsin, 10 Dec 2026; PRD CHT-02 after PR #174) |

## Checkable rules

- [ ] The realtime ADRs say how connection state recovery (Redis Streams adapter) re-checks auth and room membership (checked by: review)
- [ ] Each ADR lists at least two options, the decision, its consequences and how it is tested (the ARCH ADR standard) (checked by: review)
- [ ] `docs/architecture/` has a sequence diagram for a chat message: send, sequence, persist, fan out, acknowledge, reconnect (checked by: review)
- [ ] Each ADR ends with the questions Mohsin checks at G0 (the orchestrator copies them into `docs/gates/G0-architecture.md`) (checked by: review)
- [ ] docs/adr has ADRs for Socket.IO rooms and authorisation, message sequencing and idempotency, presence, and chat routing; each states how a cross-tenant room subscription is refused and how that is tested (checked by: Mohsin at G0)
- [ ] The handshake takes the `visitor_jwt`; recovery re-checks that the JWT's chat is the room's chat; a reused or rotated-out visitor token ends that chat's credentials; bootstrap is serialised across tabs; lifetimes match ADR 0008 section 15 (checked by: review)
- [ ] The ADRs say which socket events ride the outbox and which are sent directly, and keep ADR 0006's lock order (the ticket row before the `chat_session` row) (checked by: review)
- [ ] The `chat.*` event payload keys in `@helpdesk/api-spec/events` (ADR 0008 sections 10 and 11, including `chat.ended.state`) are confirmed, or each needed change is listed as a follow-up for its CHT story; no code changes in this story (checked by: review)
- [ ] An ADR says how an unverified chat requester is stored, including one without an email and one whose typed email already belongs to a customer: never linked, the same response either way, and how an agent merges after confirming (checked by: review, security review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| architect | ADRs, diagrams and the schema or contract | none (design story; see Checkable rules) | `docs/adr/**`, `docs/architecture/**` |

**Delivery plan (orchestrator):** one branch and one PR, built in four short architect runs, each pushed and reported before the next: (1) rooms and authorisation, with the handshake and recovery; (2) sequencing and idempotency, the outbox split and the sequence diagram; (3) presence and chat routing; (4) the unverified requester, the G0 questions and a self-check against every Checkable rule.

## Interfaces

- ADRs in `docs/adr/`, diagrams in `docs/architecture/`. Stack: Socket.IO 4.8 with the Redis Streams adapter and connection state recovery on Valkey 9 (`docs/adr/0001-tech-stack.md`). Later owner of the code: realtime-dev (`packages/realtime`, `apps/api/src/realtime`), so write the ADRs as its brief. Can run in parallel with ARCH-02a (no shared files).
- **Repo structure** (approved 9 Dec 2026, `docs/architecture/repo-structure.md` section 8): the ADRs place the code as follows: `packages/realtime` exports three entry points, `protocol` (event names and payload schemas), `client` and `server`; the Socket.IO gateways sit in `apps/api/src/realtime/gateways/`; chat use cases sit in `packages/services/src/chat/`. Write the ADRs to these paths.

## Security and privacy

- Personal data touched: none (synthetic seeds only, CLAUDE.md rule 7)
- Abuse cases: none beyond the rules

## Test approach

- Design story: acceptance is in the Checkable rules, reviewed at G0.
- Fixtures and seed data: synthetic people only (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** PERF-03, OBS-02, SEC-08
**Out of scope:** implementing socket handlers, `packages/realtime` code or the widget client (P2)
**Depends on:** ARCH-01b (#113) (messages and events persist through the event log and outbox), ARCH-02c (#112) (socket handshake uses the chosen session mechanism), ARCH-02a (#12) (visitor JWT, event payloads); all merged
**Open questions:** G0 question 16 (visitor token lifetime) is pending with Mohsin; design to the recommendation and say what changes if he chooses otherwise.
**Docs impact:** `docs/adr/` and `docs/architecture/`
**Test mapping:** filled on the story branch in `docs/stories/ARCH-02b.md`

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




## Test mapping

Design story: no runnable scenario; acceptance is the Checkable rules, reviewed at G0. The tests the ADRs describe are written with CHT-04, CHT-05 and CHT-10 in P2.
