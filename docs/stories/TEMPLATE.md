# <ID> <Short title in the user's words>

Status: Ready | In progress (branch story/<ID>-<slug>) | In review (PR #<n>) | Done (PR #<n>, <date>) | Parked
Epic: <code and name> · Phase: <P0-P6> · Priority: MVP · Size: S | M | L
Persona: <named persona from PRD section 2: Priya (owner), Marco (admin), Aisha (agent), Tom (customer), tenant developer>
Owner agent: <backend-dev | realtime-dev | frontend-dev | ai-engineer | devops-engineer | architect>
Security review: yes | no (yes if CLAUDE.md rule 5 applies)

## Story

As <specific persona>, I want <goal, not a UI element>, so that <outcome they care about>.

## Context

<1-3 sentences: why it matters, PRD section links, journey step such as J3.4>

## Acceptance criteria

```gherkin
Scenario: <happy path, one behaviour>
  Given <starting state>
  And <more state>
  When <one action by a user or the system>
  Then <observable outcome>
  And <more outcomes>

Scenario: <alternative path>

Scenario: <validation or error>

Scenario: <permission or tenant isolation>

Scenario Outline: <same behaviour, varied data>
  Examples:
    | input | outcome |
```

## Rules (measurable criteria that are not scenarios)

- [ ] <for example: p95 under 300 ms on the seeded 100k-ticket tenant>

**Non-functional links:** <NFR IDs from PRD section 18>
**Out of scope:** <explicit exclusions>
**Depends on:** <story IDs, each merged or stubbed>
**Agent notes:** <tables, endpoints, packages likely touched; ADRs to read>
**Files the owner may touch for this story:** <paths; anything outside the agent's lane needs a reason here>
**Test mapping:** <filled by test-engineer: scenario → test file and name, each tagged @<ID>>

---

## Writing rules (from PRD Appendix A)

**The story:** specific persona, never "user" · goal, not interface · the benefit is an outcome ·
INVEST · small means one agent session (S under half a day of agent work, M about a day, L up to two
days; bigger is split with SPIDR: spike, path, interface, data, rules; splits keep the ID plus a
suffix such as `CHT-05a`) · enabler work is written for the persona who benefits.

**Acceptance criteria:** outcome, not implementation · declarative Gherkin in business language, one
When per scenario, no clicks or selectors · numbers instead of adjectives · each scenario stands
alone · cover happy, alternative or edge, error, and permission or tenant isolation; UI stories add
accessibility · 3 to 8 scenarios (more means split) · Scenario Outline when only data varies.

## Definition of Ready (orchestrator ticks before assigning)

- [ ] Story follows this template, with persona, goal and benefit filled in
- [ ] Acceptance criteria cover happy, alternative, error and permission paths
- [ ] Dependencies are merged or explicitly stubbed
- [ ] Size is S, M or L; anything larger has been split
- [ ] Affected tables, endpoints and packages are named in the agent notes
- [ ] Open questions that block it are answered, or the story is parked

## Definition of Done (applies to every story)

- [ ] Every scenario has an automated test tagged with the story ID, written before the implementation and now passing
- [ ] Lint, type check, unit, integration and affected end-to-end tests pass in CI
- [ ] Cross-tenant leak tests pass; RLS policy exists for any new table
- [ ] Security reviewer has approved any change touching auth, sessions, RLS, uploads, webhooks, AI or personal data, and Mohsin has approved at gate G2 where required
- [ ] OpenAPI spec, migrations and docs updated; no secrets added
- [ ] Accessibility checks pass for changed screens
- [ ] Pull request names the story ID and links each scenario to its test
- [ ] Orchestrator has checked the acceptance criteria and merged through `scripts/merge-gate.sh`
