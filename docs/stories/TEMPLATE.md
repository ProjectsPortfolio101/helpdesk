# <ID> <Short title in the user's words>

<!-- This file is the single source for the story format. The issue form
     (.github/ISSUE_TEMPLATE/story.md) and PRD Appendix A point here. -->

Status: Ready | In progress (branch story/<ID>-<slug>) | In review (PR #<n>) | Done (PR #<n>, <date>) | Parked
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

---

## Scenario tags

Every scenario starts with the story tag and exactly one level tag, plus any of the extra tags.

| Tag | Meaning | Test the test-engineer writes |
| --- | --- | --- |
| `@<ID>` | The story, for example `@CHT-05` (a split keeps the parent's tag, `@CHT-05a`) | Required on every scenario |
| `@unit` | A pure rule in `packages/domain` or `packages/rules` | Vitest unit test |
| `@api` | Behaviour seen through the REST API | Vitest + Testcontainers integration test |
| `@worker` | A background job, email, webhook or scheduled rule | Integration test that runs the job |
| `@realtime` | Behaviour over Socket.IO | Integration test with two socket clients |
| `@ui` | Behaviour a person sees in a browser | Playwright test |
| `@eval` | Model output that varies run to run | Case in the AI-05 evaluation set, scored against its bar |
| `@a11y` | Keyboard, screen reader, focus or contrast | Playwright + axe, added to `@ui` |
| `@perf` | A timing or throughput claim | Load script with the profile named in Test approach |
| `@ci` | Behaviour of a GitHub workflow that only GitHub can run (a check, a trigger, a pinned tool) | The workflow's own job and step on the story's PR, plus a one-off smoke on a throwaway PR whose result table is pasted in the PR; mapped in the test mapping as "proved by: <workflow> › <job> › <step>" |
| `@security` | Another workspace, a role without access, or an abuse case | Must also prove the database refuses, not only the route |

## Writing rules (from PRD Appendix A)

**The story:** specific persona, never "user" · goal, not interface · the benefit is an outcome ·
INVEST · small means one agent session (S under half a day of agent work, M about a day, L up to two
days; bigger is split with SPIDR: spike, path, interface, data, rules; splits keep the ID plus a
suffix such as `CHT-05a`) · enabler work is written for the persona who benefits.

**Acceptance criteria:** outcome, not implementation · declarative Gherkin in business language, no
clicks or selectors · every scenario has a Given, exactly one When and a Then · no "or" in a When or
Then: use a Scenario Outline, or two scenarios · numbers instead of adjectives, and every number,
threshold or term in a scenario appears in Definitions and values · one level tag per scenario ·
each scenario stands alone · cover happy, alternative or edge, error, and permission or tenant
isolation; UI stories add accessibility · 3 or more scenarios, with no upper limit (Mohsin, 14 Dec 2026) · Scenario Outline when
only data varies · a check on settings or files with no action is a Checkable rule, not a scenario.

**Lanes:** a story is one user outcome, one branch and one PR. When it needs more than one agent,
"Work by lane" gives each agent its slice, and the orchestrator hands the slices out in turn on the
same branch (backend or AI first, then realtime, then frontend). An agent touches only the paths in
its row.

## Definition of Ready (orchestrator ticks before assigning)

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

## Definition of Done (applies to every story)

- [ ] Every scenario has an automated test tagged with the story ID, written before the implementation and now passing
- [ ] `@perf` scenarios pass in the named load script; `@eval` scenarios meet their AI-05 bar; `@ci` scenarios are green in the PR's own run and in the pasted smoke table
- [ ] Lint, type check, unit, integration and affected end-to-end tests pass in CI
- [ ] Cross-tenant leak tests pass; RLS policy exists for any new table
- [ ] Security reviewer has approved any change touching auth, sessions, RLS, uploads, webhooks, AI or personal data, and Mohsin has approved at gate G2 where required
- [ ] OpenAPI spec, migrations and docs updated; no secrets added
- [ ] Accessibility checks pass for changed screens
- [ ] Pull request names the story ID and links each scenario to its test
- [ ] Orchestrator has checked the acceptance criteria and merged through `scripts/merge-gate.sh`
