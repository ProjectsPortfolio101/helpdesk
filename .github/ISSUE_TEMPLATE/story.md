---
name: Story
about: One user story from the PRD (the orchestrator creates these at phase start)
title: "<ID>: <short title in the user's words>"
labels: ["story"]
---

<!-- Format: docs/stories/TEMPLATE.md. Copy the Gherkin from docs/prd/PRD.md verbatim.
     Set the milestone (phase) and labels: P0-P6, epic:<CODE>, agent:<owner>, security if CLAUDE.md rule 5 applies. -->

Epic: <code and name> · Phase: <P0-P6> · Priority: MVP · Size: S | M | L
Persona: <Priya (owner), Marco (admin), Aisha (agent), Tom (customer), tenant developer>
Owner agent: <backend-dev | realtime-dev | frontend-dev | ai-engineer | devops-engineer | architect>
Security review: yes | no

## Story

As <specific persona>, I want <goal, not a UI element>, so that <outcome they care about>.

## Context

<1-3 sentences: why it matters, PRD section, journey step such as J3.4>

## Acceptance criteria

```gherkin
Scenario: <happy path>
  Given <starting state>
  When <one action>
  Then <observable outcome>

Scenario: <alternative path>

Scenario: <validation or error>

Scenario: <permission or tenant isolation>
```

## Rules (measurable criteria that are not scenarios)

- [ ] <for example: p95 under 300 ms on the seeded 100k-ticket tenant>

**Non-functional links:** <NFR IDs>
**Out of scope:** <explicit exclusions>
**Depends on:** <#issue for each story, merged or stubbed>
**Agent notes:** <tables, endpoints, packages; ADRs to read>
**Files the owner may touch for this story:** <paths>
**Test mapping:** <filled on the story branch in docs/stories/<ID>.md>

## Definition of Ready (orchestrator ticks before moving to Ready)

- [ ] Story follows the template, with persona, goal and benefit filled in
- [ ] Acceptance criteria cover happy, alternative, error and permission paths
- [ ] Dependencies are merged or explicitly stubbed
- [ ] Size is S, M or L; anything larger has been split
- [ ] Affected tables, endpoints and packages are named in the agent notes
- [ ] Open questions that block it are answered, or the story is parked
