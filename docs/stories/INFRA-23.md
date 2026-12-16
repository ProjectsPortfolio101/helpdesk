Issue: #306

# INFRA-23 Keep CodeQL's code scanning to product code and workflows, not test files

Status: Ready (drafted by devops-engineer; ready check by the orchestrator, 16 Dec 2026; decision D49, Mohsin, 16 Dec 2026: "CodeQL skips test files; product code stays fully scanned; the actions language keeps scanning every workflow")
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: decision D49; `CLAUDE.md` rule 3 (CI green before merge: a CodeQL alert on test code stops a merge until someone dismisses it by hand), rule 5 (the PR touches `/.github/` and root `package.json`, both reserved for Mohsin in CODEOWNERS) and rule 9 (no new dependency); `docs/stories/INFRA-01.md` (CodeQL was added there as an existing workflow)
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer (tests, story file), docs-writer (changelog at close-out)
Security review: yes. The change decides which code the security scanner reads, so a wrong pattern could hide a real flaw. `/.github/` and `/package.json` are CODEOWNERS paths: the PR needs the `security` label, the security-reviewer's verdict and Mohsin's G2 approval. It touches no personal data, upload, webhook, auth or security header

## Story

As Mohsin, I want CodeQL to scan product code and the workflows but not test files, so that a finding in test-only code no longer blocks a merge until I dismiss it by hand, while a finding in product code still does.

## Context

CodeQL (`.github/workflows/codeql.yml`: advanced setup, `security-extended` queries, languages `actions` and `javascript-typescript`, `build-mode: none`) has flagged test-only code twice: an open medium alert `js/shell-command-injection-from-environment` in `tests/infra/INFRA-02a.stack.test.mjs` on `main`, and a high `js/file-system-race` on a test helper in PR #303 (dismissed as "used in tests"). Test files run only in CI and on developers' machines, with inputs the tests build themselves, so these findings are noise; each one costs a manual dismissal and a stopped merge. CodeQL's supported way to leave paths out is a `paths-ignore` list in its configuration (GitHub docs, "Customizing your advanced setup for code scanning"); here it is given inline, with the `config` input of the `init` step in `codeql.yml`, so the change stays in one workflow file inside the devops-engineer's lane. For JavaScript and TypeScript this works with `build-mode: none`. The list is one setting for the whole `init` step, so it reaches both matrix languages; the story proves it cannot match a workflow file.

## Acceptance criteria

```gherkin
@INFRA-23 @unit
Scenario Outline: Test files and fixtures are left out of the scan
  Given the exclusion list in the "config" input of "codeql.yml"
  When the list is applied to the repository path "<path>" with CodeQL's glob rules
  Then the path is excluded from the scan

  Examples:
    | path                                                     |
    | tests/infra/INFRA-02a.stack.test.mjs                     |
    | tests/infra/lib/infra-21.mjs                             |
    | tests/infra/fixtures/INFRA-14a/workflows/good-pr-policy.yml |
    | e2e/src/smoke.test.ts                                    |
    | apps/api/src/routes/tickets.routes.test.ts               |
    | apps/api/src/routes/tickets.integration.test.ts          |
    | packages/db/src/schema/tickets.spec.ts                   |
    | packages/db/src/__fixtures__/leaky-tables.ts             |
    | packages/eslint-config/fixtures/lint-text.fixture.ts     |
    | packages/testing/src/clock.test.ts                       |

@INFRA-23 @unit @security
Scenario Outline: Product code and tooling stay in the scan
  Given the exclusion list in the "config" input of "codeql.yml"
  When the list is applied to the repository path "<path>" with CodeQL's glob rules
  Then the path is not excluded from the scan

  Examples:
    | path                                             |
    | apps/api/src/server.ts                           |
    | apps/web/src/app/page.tsx                        |
    | apps/worker/src/jobs/email/send-email.job.ts     |
    | packages/services/src/tickets/create-ticket.ts   |
    | packages/db/src/schema/tickets.ts                |
    | packages/testing/src/containers/stack.ts         |
    | scripts/worktree-bootstrap.mjs                   |
    | scripts/merge-gate.sh                            |
    | evals/src/run.ts                                 |
    | apps/api/src/test-clock.ts                       |

@INFRA-23 @unit @security
Scenario: Every workflow is still scanned by the actions language
  Given the workflow "codeql.yml" and the exclusion list in its "config" input
  When the workflow's language matrix and the list are read
  Then the matrix holds exactly "actions" and "javascript-typescript"
  And no pattern in the list matches ".github/workflows/codeql.yml", ".github/workflows/verify.yml" or ".github/CODEOWNERS"

@INFRA-23 @unit @security
Scenario Outline: A pattern that would hide product code, tooling or workflows is refused
  Given a candidate exclusion list holding only the pattern "<pattern>"
  When the exclusion check reads that list
  Then the check fails and names the pattern

  Examples:
    | pattern                |
    | **                     |
    | *                      |
    | apps/**                |
    | packages/**            |
    | scripts/**             |
    | .github/**             |
    | **/*.ts                |

@INFRA-23 @unit
Scenario: The workflow hands the list to CodeQL and changes nothing else about the scan
  Given the workflow "codeql.yml" on this branch and the same file on "main"
  When the "github/codeql-action/init" step is read
  Then it sets "config" to a block holding only the "paths-ignore" list
  And it still sets "languages" to "${{ matrix.language }}", "build-mode" to "none" and "queries" to "security-extended"
  And both "github/codeql-action" steps are pinned to the same full commit SHA
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| The "config" input of "codeql.yml" | On the `github/codeql-action/init` step: `config: \|` followed by a YAML block holding one key, `paths-ignore:`, with one quoted pattern per line (`  - "<pattern>"`). No other key, no `paths:`, no `query-filters:`. A comment line just above the input names INFRA-23 and decision D49. The one-pattern-per-line shape is a rule so the test can read it with Node built-ins (no YAML dependency) |
| Exclusion list | The `paths-ignore` patterns, exactly these seven, quoted, in this order: `tests/**`, `e2e/**`, `**/*.test.*`, `**/*.spec.*`, `**/__tests__/**`, `**/__fixtures__/**`, `**/*.fixture.*`. Why each: `tests/` holds the infra tests, their helpers (`tests/infra/lib`) and fixtures (`tests/infra/fixtures`); `e2e/` is the Playwright workspace; the two suffix patterns catch tests next to code (`CLAUDE.md`: "Vitest tests sit next to the code"); `__tests__` and `__fixtures__` are the folder names tools and this repo use; `*.fixture.*` is the role suffix `CLAUDE.md` names. A plain `**/fixtures/**` is deliberately not listed: a product folder could one day carry that name, and the only such folder today holds one `.fixture.ts` file that `**/*.fixture.*` already covers |
| CodeQL's glob rules | From GitHub's documentation: `*` matches within one folder level, `**` crosses folders and may only stand at the start or end of a pattern or between slashes, never mixed with other characters in the same part; `?`, `+`, `[`, `]` and `!` are matched literally; patterns that contain `*` must be quoted in YAML; paths are relative to the repository root. The test carries a small matcher that applies these rules; it is itself tried on a few known paths first |
| Scenario 4's refused patterns | A pattern is refused when it would match any of the "must stay" probes: `apps/api/src/server.ts`, `packages/services/src/tickets/create-ticket.ts`, `scripts/worktree-bootstrap.mjs`, `scripts/merge-gate.sh`, `evals/src/run.ts`, `.github/workflows/codeql.yml` |
| Workflow files that must stay scanned | `.github/workflows/*.yml` and `.github/CODEOWNERS` (the last is not scanned by CodeQL itself; it is a probe that the list does not reach into `.github/`) |
| Scenario 5's pinned action | `github/codeql-action/init` and `github/codeql-action/analyze` each pinned to a full 40-character commit SHA, the same one on both steps (today `915412ff23e8b7659517e607487dbeae018f2934`, v4.39.5). The test does not hard-code the SHA: Renovate bumps the action in its own PRs, and a literal would turn `verify` red on every bump (code review, 16 Dec 2026). That this story leaves the pin unchanged is checked by review (checkable rule 7) |
| `packages/testing` | Its non-test source (`stack.ts`, `two-tenants.ts`, `clock.ts` and the rest) stays scanned; only its `*.test.*` files are excluded, by the suffix rule. Reason: a helper can be imported by product code later, and it holds shell and file calls that CodeQL reads well (ready check, 16 Dec 2026; Mohsin may widen this later by a new story) |

## Checkable rules

- [ ] The `config` input is the only change to the `init` step, and nothing else in the workflow changes except that input and its comment line (checked by: test `INFRA-23.static.test.mjs`, comparing the workflow with `main` line by line for everything but the `config` block and its comment, with the `@<40-character SHA> # v<version>` part of each `github/codeql-action` line masked on both sides so a Renovate bump does not trip it; review of `git diff`)
- [ ] The root `package.json` change is only the `test:infra-static` script gaining `tests/infra/INFRA-23.*.test.mjs`, and `package.json` gains no dependency (checked by: test `INFRA-23.static.test.mjs`; review of `git diff`)
- [ ] `scripts/**` is not excluded: no pattern in the list matches any file `git ls-files scripts` returns, and none matches any file `git ls-files '.github/workflows'` returns (checked by: test `INFRA-23.static.test.mjs`, which asks git for the real file lists)
- [ ] No tracked non-test source file under `apps/` or `packages/` is excluded: the test lists `git ls-files 'apps/**' 'packages/**'` with a `.ts`, `.tsx`, `.js`, `.mjs` or `.cjs` extension, removes those that match the test-name rules (`*.test.*`, `*.spec.*`, `__tests__/`, `__fixtures__/`, `*.fixture.*`), and asserts none of the rest matches the list (checked by: test `INFRA-23.static.test.mjs`)
- [ ] The story's own PR shows `codeql` › `analyze (actions)` and `analyze (javascript-typescript)` green with the new config, and the CodeQL check on the PR raises no new alert (checked by: review of the PR's checks before the merge gate)
- [ ] Real-engine proof after the merge: the open `js/shell-command-injection-from-environment` alert on `tests/infra/INFRA-02a.stack.test.mjs` is closed by GitHub as fixed on `main`'s next CodeQL run (the file still holds the flagged code, so only the exclusion can close it), and the run on `main` is green with both languages. If the alert stays open after that run, the orchestrator reports it to Mohsin and opens a follow-up; the exclusion is then not working as the matcher assumed (checked by: the orchestrator reading the code-scanning alert list after the first scan on `main`, recorded as a comment on this issue)
- [ ] No file under `.claude/**`, no `CLAUDE.md`, no `.github/CODEOWNERS`, no `.github/codeql/**`, no `scripts/merge-gate.sh`, no `renovate.json` and no `verify.yml` is in the PR's file list, and the `github/codeql-action` pins are unchanged from `main` (checked by: review of `git diff --name-only` and `git diff`)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | The `config` input with the seven-pattern `paths-ignore` list on the `init` step of `codeql.yml`, and the comment line above it; the `tests/infra/INFRA-23.*.test.mjs` entry in the root `test:infra-static` script, as INFRA-14e, INFRA-16 and INFRA-21 did; facts for docs-writer | all five | `.github/workflows/codeql.yml`, root `package.json` (the `test:infra-static` script only) |
| test-engineer | Failing tests first, in the style of `tests/infra/INFRA-21.static.test.mjs`: `INFRA-23.static.test.mjs` (scenarios 1 to 5 and checkable rules 1 to 4; carries the small glob matcher, tried on known paths first, and reads `git ls-files` for the real file lists); the story file committed on the branch | all five (tests) | `tests/infra/INFRA-23.*.test.mjs`, `docs/stories/INFRA-23.md` |
| docs-writer | The changelog entry at close-out: one sentence that test files are no longer scanned by CodeQL and where the list lives | none (documentation) | `CHANGELOG.md` |

## Interfaces

- Files: changed `.github/workflows/codeql.yml` (the `config` input and one comment line); new `tests/infra/INFRA-23.static.test.mjs`; root `package.json` (`test:infra-static` only)
- Reads: `git ls-files` output (read-only), the workflow as text
- Tables, endpoints, socket events, ticket events, jobs and webhooks: none
- ADRs to read: 0001 (CodeQL is not named there; read for the rule that a new tool needs an ADR: this story adds none, it only configures the existing one)

## Security and privacy

- Personal data touched: none
- Abuse cases:
  - A later pull request widens the list to hide a real flaw (for example `apps/**`) → scenario 4 (the check refuses it) and CODEOWNERS (`/.github/` needs Mohsin's approval, so editing the list or the workflow is gated)
  - A pattern reaches into the workflows, so the `actions` scan is blind → scenario 3
  - A product file is named like a test (for example `test-clock.ts`) and slips out → scenario 2 (`apps/api/src/test-clock.ts` stays in) and the real-file-list rule
  - A product file is hidden by a name trick (`something.test.ts` that holds real code) → accepted risk: the suffix rule is the convention `CLAUDE.md` sets for tests, and code review is the guard; stated here so the security-reviewer decides
  - The config is changed in a PR and used by that same PR's scan → CODEOWNERS gate above; the security-reviewer reads the config diff first
- The security-reviewer should confirm from the documentation that `paths-ignore` removes the files from the scan rather than only hiding their alerts; the post-merge alert closure (checkable rule 6) is the proof against the real engine

## Test approach

- Fixtures and seed data: none beyond the repository itself. The matcher is tested on known path pairs (a path that must match a pattern, one that must not). The bad candidate lists for scenario 4 are built in memory, not committed.
- Scenarios 1 to 5 run in the existing `verify` job through `test:infra-static`, with Node's built-in runner, no network, no Docker, no new dependency. They must fail before the `config` input exists.
- @perf: none. @eval: none. @ci: no scenario; the PR's own CodeQL run (checkable rule 5) and the post-merge alert closure (checkable rule 6) are reviewed by hand.

**Non-functional links:** PRD section 18, security: none after checking (no requirement names CodeQL; the product code stays fully scanned, so no scan coverage is lost for shipped code).
**Out of scope:** adding or removing languages; changing the pinned `github/codeql-action` SHAs, the `queries`, the `build-mode`, the schedule or the triggers; the "Check there is code to scan" step; a separate config file under `.github/codeql/` (the inline `config` input keeps the change in one workflow file); excluding `scripts/**`, `evals/**`, `packages/testing` non-test source, or any `apps/` or `packages/` source; per-query filters (`query-filters`) or suppressing one rule everywhere; changing alerts by hand (dismissals stay Mohsin's); a throwaway pull request to prove the exclusion; the ESLint or Oxlint test-file rules; `verify.yml`, `secret-scan.yml`, `renovate.json`; making CodeQL a required check; Dependabot or Renovate bumps of the action.
**Depends on:** none (PR #303, where the second alert appeared, is merged).
**Open questions:** none open. Answered at the ready check (16 Dec 2026): (1) the list goes inline in `codeql.yml` (`config` input), not in a new `.github/codeql/` file, so the lane stays `.github/workflows/**`; (2) `packages/testing` non-test source stays scanned; (3) `**/fixtures/**` stays out of the list; (4) the matcher is our reading of CodeQL's glob rules, and the post-merge alert closure is the proof against the real engine.
**Docs impact:** `CHANGELOG.md` only (docs-writer at close-out). No new `docs/ops/` page: the comment above the `config` input is the reference.
**Test mapping:** all in `tests/infra/INFRA-23.static.test.mjs`, named `@INFRA-23 <scenario title>` (Outline rows: one test each, the path or pattern after a colon). Scenario 1 (10 rows) → `@INFRA-23 Test files and fixtures are left out of the scan: <path>`; scenario 2 (10 rows) → `@INFRA-23 Product code and tooling stay in the scan: <path>`; scenario 3 → `@INFRA-23 Every workflow is still scanned by the actions language`; scenario 4 (7 rows) → `@INFRA-23 A pattern that would hide product code, tooling or workflows is refused: <pattern>`; scenario 5 → `@INFRA-23 The workflow hands the list to CodeQL and changes nothing else about the scan`. Checkable rules 1 to 4 → `@INFRA-23 rule: only the config input and its comment line change in the workflow`, `@INFRA-23 rule: package.json only gains the INFRA-23 test entry and no dependency`, `@INFRA-23 rule: no pattern matches a file in scripts or the workflows folder`, `@INFRA-23 rule: no tracked non-test source file under apps or packages is excluded`. Also `@INFRA-23 matcher self-test: known paths, in and out` (the glob matcher on known paths) and three in-memory self-tests, `@INFRA-23 pin self-test: a bump of both pins passes scenario 5 and rule 1`, `@INFRA-23 pin self-test: a mismatched, short or tag-only pin fails scenario 5` and `@INFRA-23 pin self-test: masking hides nothing but the pin SHA and version` (a Renovate bump passes; a changed queries line or a mismatched pin still fails). Scenario 5 and rule 1 read the pins and do not hard-code the SHA. Rules 5 to 7 by review.

## Definition of Ready (orchestrator ticks before assigning)

- [x] Story follows this template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (happy: test files excluded; alternative: the actions scan kept; error: widening refused; permission: product code and tooling stay scanned)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed (none)
- [x] Size is S, M or L; anything larger has been split (S: one workflow input, one test file)
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked
