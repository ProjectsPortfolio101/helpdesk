Issue: #312

# INFRA-26 INFRA-23 rule tests check the end state, not a diff with main

Status: Ready (light track, one combined review, decision D55)
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: `CLAUDE.md` rule 2 (a test that fails before the code exists, and passes after, for the right reason) and rule 3 (green before review: a test that fails on every legitimate later branch blocks work that is correct); `docs/stories/INFRA-23.md` (checkable rules 1 and 2, the two tests this story rewrites); `docs/stories/INFRA-25.md` if it exists when this is picked up (the first branch that adds a second `test:infra-static` entry)
Owner agent: test-engineer
Lanes: test-engineer (owner). No other lane: no workflow, `package.json` or script change
Security review: no. Only `tests/infra/INFRA-23.static.test.mjs` changes; `tests/**` is not a CLAUDE.md rule 5 path and not a CODEOWNERS path. The protection INFRA-23 gave the CodeQL list (a wrong pattern could hide a real flaw) must stay as strong as it is now: scenario 2 proves it

## Story

As Mohsin, I want the INFRA-23 rule tests to check what the CodeQL workflow and `package.json` look like now, not how they differ from `main`, so that a later branch that adds its own `test:infra-static` entry or changes `codeql.yml` for a good reason is not stopped by a test written to review one pull request, and the CodeQL protection stays checked on every branch.

## Context

INFRA-23 (issue #306, PR #308, merged) added `tests/infra/INFRA-23.static.test.mjs`. Two of its checkable-rule tests read the copy of a file on `main` and compare it with the working tree: "only the config input and its comment line change in the workflow" (rule 1, `.github/workflows/codeql.yml`) and "package.json only gains the INFRA-23 test entry and no dependency" (rule 2). They were a review of the INFRA-23 pull request that became permanent tests. On a later branch that legitimately adds another `test:infra-static` entry (INFRA-25 does) or edits `codeql.yml`, they fail; on `main` they compare `main` with itself, so they prove nothing. House rule from now on: no permanent test compares a file with `main`. Rules 3 and 4 of the same file do not have this flaw: they read `git ls-files` and the working tree only, so they stay as they are (the Definitions table gives the reason).

## Acceptance criteria

```gherkin
@INFRA-26 @unit
Scenario: A branch that adds a second test:infra-static entry still passes
  Given a package.json whose "test:infra-static" script runs the INFRA-23 entry
  And a second entry "tests/infra/INFRA-25.*.test.mjs" added after it
  When the INFRA-23 package.json rule is applied to that text
  Then the rule passes

@INFRA-26 @unit @security
Scenario Outline: A paths-ignore block that loses a pattern fails
  Given the CodeQL workflow text with the pattern "<pattern>" removed from the "paths-ignore" list
  When the INFRA-23 workflow rule is applied to that text
  Then the rule fails, and its message names "<pattern>" as missing
  Examples:
    | pattern                |
    | tests/**               |
    | e2e/**                 |
    | **/*.test.*            |
    | **/*.spec.*            |
    | **/__tests__/**        |
    | **/__fixtures__/**     |
    | **/*.fixture.*         |

@INFRA-26 @unit
Scenario: A later change to codeql.yml outside the config block still passes
  Given the CodeQL workflow text with the cron schedule changed, one extra step added, and both github/codeql-action pins moved to another full SHA
  When the INFRA-23 workflow rule is applied to that text
  Then the rule passes

@INFRA-26 @unit @security
Scenario Outline: A workflow that breaks an INFRA-23 promise still fails
  Given the CodeQL workflow text with "<change>"
  When the INFRA-23 workflow rule is applied to that text
  Then the rule fails
  Examples:
    | change                                                              |
    | the init and analyze steps pinned to two different SHAs             |
    | the init step pinned to a tag instead of a full SHA                 |
    | "queries: security-extended" changed to "queries: default"          |
    | "build-mode: none" changed to "build-mode: autobuild"               |
    | an extra key "paths:" added to the config block                     |
    | the comment line above "config" no longer naming INFRA-23 and D49   |

@INFRA-26 @unit @security
Scenario: A package.json that drops the INFRA-23 entry fails
  Given a package.json whose "test:infra-static" script no longer runs the INFRA-23 entry
  When the INFRA-23 package.json rule is applied to that text
  Then the rule fails, and its message names "tests/infra/INFRA-23.*.test.mjs"

@INFRA-26 @unit
Scenario Outline: A test file that needs a package beyond Node built-ins fails
  Given the INFRA-23 test file text with "<change>"
  When the INFRA-23 dependency rule is applied to that text
  Then the rule fails
  Examples:
    | change                                                   |
    | the line import YAML from 'yaml' added                   |
    | the line import { z } from 'zod' added                   |
    | the line import x from '../../package.json' added        |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| The INFRA-23 entry | The word group `tests/infra/INFRA-23.*.test.mjs` inside the `test:infra-static` script of the root `package.json` |
| "A second entry" | `tests/infra/INFRA-25.*.test.mjs`, appended after the INFRA-23 entry. The test builds it in memory from the real `package.json` text; nothing is written to disk |
| The INFRA-23 package.json rule | Passes when `scripts["test:infra-static"]` is a string that contains the INFRA-23 entry; otherwise it fails with a message naming the entry. It does not read `main`, does not compare the script with anything, and does not check `dependencies` or `devDependencies` (other stories may add them) |
| The INFRA-23 dependency rule | Passes when every static `import` specifier in `tests/infra/INFRA-23.static.test.mjs` starts with `node:` or with `./` or `../` and, for a relative one, resolves to a file under `tests/infra/`. This is how "INFRA-23 added no dependency" is checked as an end state: the test needs no package outside Node. The negative rows try it on in-memory text. The third row is refused because a relative path that leaves `tests/infra/` is not a sibling helper |
| The seven patterns | `tests/**`, `e2e/**`, `**/*.test.*`, `**/*.spec.*`, `**/__tests__/**`, `**/__fixtures__/**`, `**/*.fixture.*`, in this order (INFRA-23 Definitions and values) |
| The INFRA-23 workflow rule | Passes when all of these hold on the text given: the init step's `config` block is exactly `paths-ignore:` plus the seven patterns, in order, and no other key; the line above `config` is a comment naming INFRA-23 and D49; the init step still has `languages: ${{ matrix.language }}`, `build-mode: none` and `queries: security-extended`; the init and analyze steps are each pinned to a full 40-character SHA and to the same one (the SHA is read, never hard-coded, so a Renovate bump passes); the matrix `language` list is `[actions, javascript-typescript]`. It compares nothing with `main` |
| "Names the pattern as missing" | The assertion message contains the pattern in double quotes, so a reader sees which one went |
| Both pins moved to another full SHA | `github/codeql-action/init@<40 hex> # v<version>` and `.../analyze@<same 40 hex> # v<version>` rewritten to `a` repeated 40 times and `# v9.9.9` |
| Rules 3 and 4 | `INFRA-23.static.test.mjs` tests "no pattern matches a file in scripts or the workflows folder" and "no tracked non-test source file under apps or packages is excluded". They read the list from the working tree and file names from `git ls-files`. Nothing in them reads `main`, so they are end-state checks and stay unchanged. Their floors (more than 5 files, more than 20 source files) stay |

## Checkable rules

- [ ] `tests/infra/INFRA-23.static.test.mjs` no longer reads another ref: it holds no `origin/main`, no `'main'` ref string, no `git show` call and no `fileOnMain` helper (checked by: a test in the same file that reads the file's own text, named `@INFRA-26 rule: no test in this file reads main`)
- [ ] The helper `differenceOutsideConfig` is removed if nothing uses it after the rewrite, and the three in-memory pin self-tests keep their value: a Renovate bump of both pins passes, a mismatched, short or tag-only pin fails, and a changed `queries` or `build-mode` line fails (checked by: scenarios 3 and 4 above, which replace them; review that no scenario of INFRA-23 lost coverage)
- [ ] On `main` the whole file passes, and on a branch with a second `test:infra-static` entry it passes (checked by: `pnpm test:infra-static` in the PR, and a run on a scratch copy of the branch with the INFRA-25 entry added; result pasted in the PR)
- [ ] The only file changed outside the story file is `tests/infra/INFRA-23.static.test.mjs`; the test names that INFRA-23's mapping lists for rules 3 and 4 and for scenarios 1 to 5 of INFRA-23 are unchanged (checked by: review of the diff)
- [ ] INFRA-23's story file is not edited. Its mapping line names the two rewritten tests; the PR body records their new names (checked by: review)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| test-engineer | The two rule tests rewritten as end-state checks on text, with in-memory variants for each scenario; the story file with its Test mapping line | all six | `tests/infra/INFRA-23.static.test.mjs`, `docs/stories/INFRA-26.md` |

Because the tests are the product here, there is no failing-first step against product code: the test-engineer first adds the scenario tests (scenarios 1 and 3 fail today because the old tests read `main`, which cannot be shown on `main` itself; they are shown failing on a scratch copy of the branch with the INFRA-25 entry added and the pins bumped), then replaces the two old rule tests.

## Interfaces

- Tables, endpoints, socket events, ticket events, jobs and webhooks: none
- ADRs to read: none (no tool or dependency is added)

## Test approach

- Fixtures and seed data: none on disk. Every variant is built in memory from the real `codeql.yml`, `package.json` and test-file text, so nothing is committed as a fixture and nothing writes.
- Style: Node's built-in test runner, `node:assert/strict`, Node built-ins only, as in INFRA-21 and INFRA-23. No YAML dependency.
- @ci: none. The file runs inside `test:infra-static`, which `verify` already runs.

**Non-functional links:** none (checked: PRD section 18 has no requirement on test maintenance)
**Out of scope:** any change to `.github/workflows/**`, root `package.json`, `scripts/**` or CODEOWNERS; changing INFRA-23's patterns, pins or matcher; the matcher self-test and the in-memory glob scenarios; the two other INFRA test files (a sweep of other INFRA tests for the same flaw is a separate story if the orchestrator wants one; this story names none); checking that `package.json` has no dependency at all (not an INFRA-23 promise); the house-rule wording itself (a `meta/*` PR for Mohsin)
**Depends on:** none (INFRA-23, #306, merged by PR #308)
**Open questions:** none blocking. Not blocking: whether to add the house rule "no permanent test compares a file with `main`" to `CLAUDE.md` or the test-engineer agent file (Mohsin's files; the orchestrator proposes it in a `meta/*` PR)
**Docs impact:** none
**Test mapping:** all in `tests/infra/INFRA-23.static.test.mjs`, named `@INFRA-26 <scenario title>` (Outline rows: one test each, the row value after a colon). Scenario 1 → `@INFRA-26 A branch that adds a second test:infra-static entry still passes`; scenario 2 (7 rows) → `@INFRA-26 A paths-ignore block that loses a pattern fails: <pattern>`, plus two additions under its checkable rule (the list must be exactly the seven patterns, in order): `@INFRA-26 A paths-ignore block with an extra pattern after the seventh fails` and `@INFRA-26 A paths-ignore block with two patterns swapped fails`, both expecting the "not the seven patterns" message; scenario 3 → `@INFRA-26 A later change to codeql.yml outside the config block still passes`; scenario 4 (6 rows) → `@INFRA-26 A workflow that breaks an INFRA-23 promise still fails: <change>`; scenario 5 → `@INFRA-26 A package.json that drops the INFRA-23 entry fails`; scenario 6 (3 rows) → `@INFRA-26 A test file that needs a package beyond Node built-ins fails: the line <import line> added`. Checkable rule 1 → `@INFRA-26 rule: no test in this file reads main`, with `@INFRA-26 the other-ref check notices the old code` proving that check can fail. The two rewritten INFRA-23 rule tests are now `@INFRA-23 rule: codeql.yml keeps every INFRA-23 promise` (was "only the config input and its comment line change in the workflow") and `@INFRA-23 rule: package.json runs the INFRA-23 test entry` (was "package.json only gains the INFRA-23 test entry and no dependency"). The in-memory pin self-test "a bump of both pins passes" is now `@INFRA-23 pin self-test: a bump of both pins passes scenario 5 and the workflow rule`; "masking hides nothing but the pin SHA and version" is removed (scenarios 3 and 4 replace it); "a mismatched, short or tag-only pin fails scenario 5" is unchanged (it keeps the short-pin case that no scenario row covers). The dependency rule also runs on the real file as `@INFRA-23 rule: the test file needs no package beyond Node built-ins` ("INFRA-23 added no dependency" as an end state, per the Definitions table). Rules 3 and 4 of INFRA-23 and the other INFRA-23 scenario tests are unchanged.
