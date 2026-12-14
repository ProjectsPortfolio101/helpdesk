Issue: (the orchestrator adds the number)

# INFRA-16 Renovate never offers a snapshot build of the database library

Status: Ready (orchestrator Definition of Ready check, 14 Dec 2026; Mohsin asked for it on 14 Dec after Renovate PR #276 offered `drizzle-orm` `1.0.0-rc.6` → `1.0.0-rc.5-ab785fc`).
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: `docs/adr/0001-tech-stack.md` (Drizzle 1.0, pinned); `CLAUDE.md` stack line "Drizzle 1.0 (pinned)"; `renovate.json`
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer (tests)
Security review: no (`renovate.json` is not a rule 5 path). The rule only narrows which versions Renovate may propose; Mohsin still reviews every dependency PR

## Story

As Mohsin, I want Renovate to offer only real releases of `drizzle-orm`, in their own pull request at an exact version, so that a weekly dependency PR never slips our pinned database library back to an unofficial snapshot build and I can merge the other updates without picking them apart.

## Context

Renovate sorts a snapshot build such as `1.0.0-rc.5-ab785fc` above `1.0.0-rc.6`, because the commit hash looks like a later pre-release part. PR #276 (npm minor and patch group) therefore proposes a downgrade of `drizzle-orm` from `1.0.0-rc.6` to a snapshot, alongside five safe updates. After this story merges, Renovate rebuilds #276 on its next run without the snapshot, and `drizzle-orm` updates arrive in a PR of their own.

## Acceptance criteria

```gherkin
@INFRA-16 @unit
Scenario: Renovate refuses a snapshot build of the database library
  Given the repository's Renovate settings in "renovate.json"
  When the allowed-versions rule that matches "drizzle-orm" is checked against "1.0.0-rc.5-ab785fc"
  Then the version is not allowed

@INFRA-16 @unit
Scenario Outline: Renovate still offers real releases of the database library
  Given the repository's Renovate settings in "renovate.json"
  When the allowed-versions rule that matches "drizzle-orm" is checked against "<version>"
  Then the version is allowed

  Examples:
    | version    |
    | 1.0.0-rc.7 |
    | 1.0.0      |
    | 1.0.1      |
    | 1.1.0      |

@INFRA-16 @unit
Scenario: Database library updates come in their own pull request at an exact version
  Given the repository's Renovate settings in "renovate.json"
  When the package rule that matches "drizzle-orm" is read
  Then it sets no group, pins the exact version and never auto-merges
```

## Definitions and values

| Term | Value |
| --- | --- |
| Snapshot build | A version with a commit hash of 7 or more lower-case hex characters as its last dash-separated part, after the release or pre-release (`1.0.0-rc.5-ab785fc`, `0.0.0-ab785fc0`) |
| Real release | Any other semantic version, including pre-releases such as `1.0.0-rc.7` |
| Allowed-versions rule | Renovate's `allowedVersions` in the package rule; the regex forms `/…/` and `!/…/` are allowed |
| Packages the rule matches | `drizzle-orm` and `drizzle-kit` |
| "Sets no group" | `groupName` is `null` in that rule, so the package leaves the "npm minor and patch" group |
| "Pins the exact version" | `rangeStrategy` is `pin` |
| "Never auto-merges" | `automerge` is `false` |

## Checkable rules

1. `renovate.json` stays valid JSON, and every existing rule keeps its meaning.
2. The test evaluates the rule's own `allowedVersions` value; it does not repeat the regex.
3. No network call and no new dependency in the test.

## Out of scope

Choosing a newer `drizzle-orm` version; changing other packages' rules; Renovate's schedule.

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer | `tests/infra/INFRA-16.static.test.mjs`, written first and failing, in the style of the neighbouring `tests/infra/*.static.test.mjs`; `docs/stories/INFRA-16.md` | all three (tests) | `tests/infra/INFRA-16.static.test.mjs`, `docs/stories/INFRA-16.md` |
| devops-engineer (owner) | One package rule in renovate.json with a description naming ADR 0001 and PR #276; tests/infra/INFRA-16.static.test.mjs added to the root test:infra-static script so pnpm verify runs it; this row updated in docs/stories/INFRA-16.md | all three | renovate.json; root package.json (the test:infra-static script only); docs/stories/INFRA-16.md (this row only) |

## Interfaces

Files: `renovate.json`, root `package.json` (`test:infra-static`). Tables, endpoints, socket events, ticket events, jobs: none. ADR: 0001 (Drizzle pinned).

## Test approach

A Node static test reads `renovate.json`, finds the package rule whose `matchPackageNames` includes `drizzle-orm`, and turns its `allowedVersions` into a predicate (`/re/` allows matches, `!/re/` allows non-matches). It checks the versions above and the three rule fields. It must fail on today's `renovate.json`, where no such rule exists. It runs in `pnpm verify` like the other `tests/infra` static tests.

## Definition of Ready (14 Dec 2026, orchestrator)

- [x] Story follows the template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (no permission path applies to repository settings)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged (none)
- [x] Size is S with 3 scenarios
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected files and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] No open questions
