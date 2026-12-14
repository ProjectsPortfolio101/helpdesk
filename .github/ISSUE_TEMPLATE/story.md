---
name: Story
about: One user story from the PRD (the orchestrator creates these at phase start)
title: "<ID>: <short title in the user's words>"
labels: ["story"]
---

<!-- Format, scenario tags, writing rules and the Definition of Ready and Done: docs/stories/TEMPLATE.md.
     Keep this skeleton in step with it. Copy the Gherkin from docs/prd/PRD.md verbatim.
     Set the milestone (phase) and labels: P0-P6, epic:<CODE>, agent:<owner>, security if CLAUDE.md rule 5 applies. -->

Epic: <code and name> · Phase: <P0-P6> · Priority: MVP · Size: S | M | L
Persona: <named persona from PRD section 2: Priya (owner), Marco (admin), Aisha (agent), Tom (customer), tenant developer>
Journey step: <J1 to J5 step from PRD section 3, or "enabler">
PRD refs: <requirement IDs and sections, for example CHT-05, section 16, PERF-03>
Owner agent: <one agent, confirmed by the orchestrator at Ready>
Lanes: <owner, plus each supporting agent; must match "Work by lane">
Security review: yes | no (yes if CLAUDE.md rule 5 applies)

## Story

As <specific persona>, I want <goal, not a UI element>, so that <outcome they care about>.

## Context

<1-3 sentences: why it matters. Link the PRD section, any definition table it relies on
(for example section 19 metrics), and for UI stories the design canvas screen and DESIGN.md.>

## Acceptance criteria

```gherkin
@<ID> @api
Scenario: <happy path, one behaviour>
  Given <starting state>
  And <more state>
  When <one action by a person or the system>
  Then <observable outcome>
  And <more outcomes of that same action>

@<ID> @api @security
Scenario: <permission or another workspace>
  Given <state in workspace B, or a role without access>
  When <the same action>
  Then <refused, and what is not returned or changed>

@<ID> @ui @a11y
Scenario: <accessible use, for UI stories>
  Given <a keyboard or screen-reader user>
  When <the action>
  Then <what is announced or focused>

@<ID> @api
Scenario Outline: <same behaviour, varied data>
  Given <state with <input>>
  When <action>
  Then <outcome>
  Examples:
    | input | outcome |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| <for example "retrieval threshold"> | <similarity 0.35 or more; tuned by AI-05> |
| <quoted copy, for example "Messages must be 10,000 characters or less"> | <i18n key, for example chat.message.tooLong> |

## Checkable rules

- [ ] <measurable rule that is not a scenario> (checked by: test <name> | CI script <name> | eval <name> | review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| <owner> | <for example API and domain rules> | <scenario names> | <paths> |
| <supporting agent> | <for example composer UI> | <scenario names> | <paths> |

## Interfaces

- Tables: <new or changed tables, each with tenant_id and an RLS policy>
- Endpoints: <METHOD /path>
- Socket events: <name and payload>
- Ticket events: <event type and source>
- Jobs and webhooks: <queue or job names; webhook event names>
- ADRs to read: <numbers and titles>

## Security and privacy

<Only when Security review is yes.>

- Personal data touched: <fields, or none>
- Abuse cases: <case> → <scenario that covers it>

## Test approach

- Fixtures and seed data: <what the tests need; synthetic people only>
- @perf: <load profile and script, for example PERF-03 with the QA-04 k6 script>
- @eval: <eval set and pass rate from AI-05>
- @ci: <the workflow job and step that prove each scenario, and the smoke PR's steps>

**Non-functional links:** <NFR IDs from PRD section 18, or "none" after checking>
**Out of scope:** <explicit exclusions; never "not stated">
**Depends on:** <#issue for each story, merged or stubbed>
**Open questions:** <question and its issue link, marked blocking or not; or "none">
**Docs impact:** <guide or help-centre pages that change, or "none">
**Test mapping:** <filled by test-engineer on the story branch: scenario → test file and name>

## Definition of Ready (orchestrator ticks before moving to Ready)

- [ ] Story follows this template, with persona, goal and benefit filled in
- [ ] Acceptance criteria cover happy, alternative, error and permission paths
- [ ] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [ ] Every number, threshold and term in a scenario is in Definitions and values
- [ ] Dependencies are merged or explicitly stubbed
- [ ] Size is S, M or L; anything larger has been split (there is no limit on the number of scenarios: every acceptance criterion gets its test; Mohsin, 14 Dec 2026)
- [ ] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [ ] Affected tables, endpoints, events and ADRs are named in Interfaces
- [ ] Out of scope is filled in
- [ ] Open questions that block it are answered, or the story is parked
