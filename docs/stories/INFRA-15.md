Issue: #272

# INFRA-15 The two-tenant leak test passes reliably on CI

Status: Built, ready for review (test-engineer, 13 Dec 2026). Was: Ready (orchestrator Definition of Ready check, 13 Dec 2026). ID changed from the draft name TEST-FLAKE-01 to INFRA-15 because the merge gate and the PR check need `<LETTERS>-<digits>`.
Epic: INFRA Infrastructure (orchestrator, 13 Dec 2026) · Phase: P0 · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: BUILD-PLAN P0; `CLAUDE.md` rules 3 ("green before review") and 4 (leak tests); ADR 0002 (tenancy and RLS); `docs/stories/INFRA-03.md` (the helper)
Owner agent: test-engineer
Lanes: test-engineer (owner)
Security review: no (`packages/testing/**` is not a rule 5 path). The helper is the tool every leak test relies on, so the code-reviewer checks the "it must still fail on a leak" scenario with extra care

## Story

As Mohsin, I want the two-tenant leak test to pass every time on CI when nothing is wrong, so that a red check means a real fault and nobody learns to press "re-run".

## Context

On 13 Dec 2026 the check `verify` failed on PR #264 (run 49162131003, attempt 1) because one test timed out: `@unit expectNoCrossTenantRows passes for every tenant table when RLS holds, in both directions`, in `packages/testing/src/tenancy/two-tenants.integration.test.ts`. Vitest's default limit is 5,000 ms and the test took 5,572 ms. Re-running the same commit passed in 3,636 ms (attempt 2). An earlier run on PR #261 (run 49157866015) passed in 4,420 ms, so the test is already close to its limit on ordinary runs and will fail again.

What the code shows (read at `39aac25`, not yet measured): the test calls the helper for each of the 41 tenant tables in both directions, and the helper asks two questions each time, so 164 queries. Every query opens its own database connection as `helpdesk_api`, starts a transaction, sets the tenant, runs, rolls back and closes (`tenancy/two-tenants.ts`, the `query` method). At 22 to 34 ms per connection on a shared two-CPU runner that is 3.6 to 5.6 s, which matches. The cost grows by four connections with every table added to `TENANT_TABLES`, so raising the limit alone only delays the next failure. The container start is not the cause: it happens in `beforeAll`, which has its own limit of 240,000 ms and was not the step that failed.

## Acceptance criteria

```gherkin
@INFRA-15 @unit
Scenario Outline: The leak check opens a fixed number of connections however many tables it covers
  Given the migrated stack with two seeded tenants
  And a counter on the connections opened as the role "helpdesk_api"
  When the leak check runs in both directions for <tables>
  Then at most 4 connections were opened as "helpdesk_api"
  Examples:
    | tables                    |
    | 1 tenant table            |
    | every tenant table (41)   |

@INFRA-15 @unit @security
Scenario Outline: One tenant's context never carries over into the next query
  Given the migrated stack with two seeded tenants A and B, each with tickets
  When the handles run these queries in order, each selecting tenant_id from the ticket table with no WHERE: "<order>"
  Then every result holds only the tenant id of the handle that ran it
  Examples:
    | order                                                              |
    | A, B, A, B                                                         |
    | A refused by Postgres (a table that does not exist), then B, then A |

@INFRA-15 @unit @security
Scenario Outline: The leak check still fails when row-level security is wrong
  Given the table fixture "<fixture>" created as the superuser and granted to "helpdesk_api"
  When the leak check runs for it in both tenants
  Then the check throws an error that matches "<message>"
  Examples:
    | fixture             | message                                          |
    | leaky_fixture       | leaky_fixture.*can read 1 row\(s\) of another tenant |
    | open_policy_fixture | open_policy_fixture.*can read 1 row\(s\) of another tenant |
    | empty_fixture       | empty_fixture.*no row                            |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| The leak check | `expectNoCrossTenantRows` in `packages/testing/src/tenancy/two-tenants.ts`, called once per table and direction |
| Every tenant table (41) | The length of `TENANT_TABLES` in `packages/db/src/tables.ts` at `39aac25`. The test reads the live list, so the number in the Outline is for the reader, not a constant to hard-code |
| Both directions | Owner A with intruder B, then owner B with intruder A |
| Counter on connections | The test counts calls to `connect` on `pg.Client` whose user is `helpdesk_api` (for example with `vi.spyOn(pg.Client.prototype, 'connect')` and a look at the client's connection parameters). Superuser connections made by the test for setup are not counted |
| At most 4 | Two tenants need one connection each; 4 leaves room for one retry each. The limit is on the count, which does not vary run to run, so the check cannot itself be flaky |
| Refused by Postgres | A query that raises an error, for example a select from a table that does not exist. Its transaction must end, and the next query must work |
| The three fixtures | Exactly the ones in the existing tests of the same file: a table without row-level security, a table whose policy lets everyone in, and an empty table |
| Observed durations of the slow test on CI | 5,572 ms (failed, run 49162131003 attempt 1), 3,636 ms (same run, attempt 2), 4,420 ms (run 49157866015) |
| Explicit limit | 15,000 ms on this one test: about 3 times the worst duration seen, and several times what it should take once the connections are cut (open question 2) |
| CI-like load | Docker Desktop limited to 2 CPUs, with `pnpm --filter @helpdesk/db test:integration` running at the same time, because turbo runs both suites together on CI |

## Checkable rules

- [ ] The cause is measured before anything is changed: a table in the PR shows, for one run of the slow test under CI-like load, the time spent in connect, in the tenant setting, in the query and in rollback and close, summed over the 164 queries. If connect and close are not the larger share, stop and return to the orchestrator with the table (open question 3) (checked by: review of the PR)
- [ ] The slow test carries an explicit limit of 15,000 ms, with a comment giving the observed durations and the reason, and no other test in the package changes its limit (checked by: review, and test `two-tenants.integration.test.ts` itself)
- [ ] No retry setting is added (`retry`, `--retry`, a re-run loop) because it would hide the cause (checked by: review)
- [ ] Ten runs in a row of `pnpm --filter @helpdesk/testing test:integration` under CI-like load all pass, and the slowest run of the leak check takes less than half of its limit, 7,500 ms. The ten durations are in the PR (checked by: review of the PR)
- [ ] The three existing negative tests (no row-level security, open policy, empty table) and the existing tests of the file pass unchanged, and no scenario row or assertion of them is weakened (checked by: `git diff` read by the code-reviewer)
- [ ] Only files under `packages/testing/` and `docs/stories/INFRA-15.md` change (checked by: `git diff --name-only`)
- [ ] After merge, the next 10 CI runs on `main` that execute this suite show no timeout in it (checked by: the orchestrator reading the run list, recorded in the changelog PR)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer (owner) | The measurement table; the connection counter test and the interleaving test, written first and failing; the change to the helper's `query` so that connections are not opened per query (the helper keeps its promises: logs in as `helpdesk_api`, sets `app.tenant_id` for one transaction only, rolls back, never as a superuser); the explicit limit on the slow test; the ten-run evidence; `docs/stories/INFRA-15.md` | all three | `packages/testing/**`, `docs/stories/INFRA-15.md` |

Test first applies: the counter test fails on the current helper (164 or more connections), then passes after the change. The interleaving test and the three negative tests must pass before and after, so they prove the speed-up changed nothing about what the helper checks.

## Interfaces

- Tables: none
- Endpoints: none
- Socket events: none
- Ticket events: none
- Jobs and webhooks: none
- Exports kept as they are: `twoTenants`, `TenantHandle.query`, `expectNoCrossTenantRows`, `startStack`. If the fix needs a way to close a handle's connection, the new member is added to `TenantHandle` and documented with TSDoc, and `stack.reset()` or `stack.stop()` closes any connection still open, so a test cannot leave one behind
- ADRs to read: 0002 (tenancy and RLS: the app role never bypasses row-level security)

## Test approach

- Fixtures and seed data: the existing `twoTenants` seed (synthetic tenants) and the existing leak fixtures; no new data
- The counter test and the interleaving test sit in `packages/testing/src/tenancy/two-tenants.integration.test.ts`, run by `test:integration`, and need Docker
- The ten-run evidence is gathered by hand on the Mac mini with Docker limited to 2 CPUs, because no workflow may be changed in this lane
- @perf, @eval: none

**Non-functional links:** none found (a test-tooling story)
**Out of scope:** a package-wide or repository-wide test timeout; retry settings; the integration tests of `@helpdesk/db`, which run 1 to 2 s per test on CI and carry the same default limit (a separate story if the same failure appears there); changes to `.github/workflows/`, `turbo.json` or the Docker image (devops lane); a faster Postgres start-up
**Depends on:** none (INFRA-03, which added the helper, is merged as PR #261)
**Open questions:**
1. **Answered (orchestrator, 13 Dec 2026): the ID is INFRA-15**, the next free number in the INFRA epic, so the branch is `story/INFRA-15-...`. The question was: The merge gate and the PR check read the story ID from the branch with `[A-Z]+-[0-9]+[a-z]?`, so a branch `story/INFRA-15-...` is refused as `unknown-branch-kind` and by the gate. (a) Use an ID with letters, a dash and digits only, for example `FLAKE-01` (the QA epic label stays). (b) Use the next number in an existing epic, for example `QA-05` (the orchestrator knows which are taken). (c) Mohsin widens the gate's pattern. Recommend (a) or (b); (c) touches `scripts/merge-gate.sh`, which only Mohsin edits. Blocking: the issue title, the branch and the scenario tags all carry the ID
2. How much to raise the limit. Recommend 15,000 ms on the one test (not the package), as the safety net after the fix; the connection count is the real guard. Alternative: 30,000 ms, which also covers a cold start but would let a regression to slow queries pass for longer. Not blocking
3. If the measurement shows connection set-up is not the main cost (for example the CPU share of the parallel `@helpdesk/db` suite is), the helper change may not help. Options: (a) keep the count test as a guard, raise the limit only, and open a devops story to run the two integration suites one after the other in CI; (b) leave the suite as is and only raise the limit. Recommend (a). Blocking only if it happens
**Docs impact:** none
**Test mapping:** all in `packages/testing/src/tenancy/two-tenants.integration.test.ts`
- Scenario 1 (Outline, 2 rows): `@INFRA-15 the leak check opens a fixed number of connections however many tables it covers` > `@unit at most 4 connections are opened as helpdesk_api for 1 tenant table, in both directions` and `... for every tenant table (41), in both directions`
- Scenario 2 (Outline, 2 rows): `@INFRA-15 one tenant's context never carries over into the next query` > `@unit @security every result holds only the tenant id of the handle that ran it: A, B, A, B` and `... : A refused by Postgres (a table that does not exist), then B, then A`
- Scenario 3 (Outline, 3 rows): `@INFRA-15 the leak check still fails when row-level security is wrong` > `@unit @security the check throws for leaky_fixture in both tenants`, `... for open_policy_fixture in both tenants`, `... for empty_fixture in both tenants`
- Call queue (no scenario, interface promise that un-awaited calls on one handle run in order): `@INFRA-15 un-awaited calls on one handle never share a transaction` > `@unit @security ten un-awaited ticket queries per handle, with a refused one between, each see only their own tenant`
- Interface promise (no scenario): `@INFRA-15 handles do not leave connections behind` > `@unit stack.reset() closes the connection a handle kept open`

## Definition of Ready (13 Dec 2026, draft author's ticks; the orchestrator confirms)

- [x] Story follows the template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (the second and third scenarios carry the error and tenant paths)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged (INFRA-03, PR #261)
- [x] Size is S with 3 scenarios
- [x] Owner agent is confirmed (orchestrator, 13 Dec 2026), and Work by lane lists every agent and path the story needs (done)
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered (question 1: the ID is INFRA-15, orchestrator, 13 Dec 2026; questions 2 and 3 do not block)
