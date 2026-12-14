Issue: #262

# INFRA-14a GitHub checks every PR body and labels security PRs by itself

Status: Backlog (draft, 13 Dec 2026, for the orchestrator's Definition of Ready check). Split from INFRA-14: 14a needs no new credential and can ship at once; 14b (board automation) waits on a credential Mohsin must create.
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: BUILD-PLAN P0; `CLAUDE.md` rules 1, 5 and "Pull requests"; `scripts/merge-gate.sh`; ADR 0001 (supply chain); `docs/guides/github-projects.md`
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer, docs-writer
Security review: yes (rule 5 lists no workflow path, but these workflows read untrusted PR text and 14a adds the label that decides whether the security gate runs; see Security and privacy)

## Story

As Mohsin, I want GitHub to check every PR body and to label security PRs by itself, so that a missing issue link, scenario table or `security` label is caught when the PR opens and not at the merge gate.

## Context

Today `scripts/merge-gate.sh` is the first place a malformed PR body is noticed, and the `security` label (which switches on the security-reviewer verdict and Mohsin's G2 approval in that gate) is applied by hand, so a forgotten label silently skips the security gate. 14a moves both earlier, using only the built-in `GITHUB_TOKEN`. Approved by Mohsin on 13 Dec 2026 as part of INFRA-14. Board automation is INFRA-14b.

## Acceptance criteria

```gherkin
@INFRA-14a @unit
Scenario: A complete story PR passes the policy check
  Given a PR from head "story/INFRA-99-example" to main titled "INFRA-99: Example title"
  And its body has a line "Closes #123" and a table header line containing "| Scenario"
  When the PR policy check runs
  Then the check passes

@INFRA-14a @unit
Scenario Outline: A PR that breaks a rule fails and the message names the rule
  Given a PR from head "<head>" to main titled "<title>" with the body fixture "<body>"
  When the PR policy check runs
  Then the check fails
  And the failure message contains the rule id "<rule>"
  Examples:
    | head                   | title              | body                  | rule                     |
    | story/INFRA-99-example | INFRA-99: Example  | no-closes-line        | missing-closes           |
    | story/INFRA-99-example | INFRA-99: Example  | closes-mid-line       | missing-closes           |
    | story/INFRA-99-example | INFRA-99: Example  | other-keyword-first   | closes-not-first         |
    | story/INFRA-99-example | INFRA-99: Example  | no-scenario-table     | missing-scenario-table   |
    | story/INFRA-99-example | INFRA-99: Example  | todo-marker           | todo-marker              |
    | story/INFRA-99-example | INFRA-98: Example  | complete              | title-id-mismatch        |
    | story/INFRA-99-example | INFRA-99 Example   | complete              | title-format             |
    | design/UX-04-board     | UX-04 Board        | complete              | title-format             |
    | fix/typo               | Fix a typo         | complete              | unknown-branch-kind      |

@INFRA-14a @unit
Scenario Outline: Branches that carry no story are exempt
  Given a PR from head "<head>" to main whose body has no closing line and no scenario table
  When the PR policy check runs
  Then the check passes
  And the output says the PR is exempt because of the prefix "<prefix>"
  Examples:
    | head                    | prefix      |
    | prd/step-2-sign-in      | prd/        |
    | meta/hook-gaps          | meta/       |
    | plan/p0-step-2          | plan/       |
    | renovate/github-actions | renovate/   |
    | dependabot/npm/foo      | dependabot/ |

@INFRA-14a @unit
Scenario Outline: A PR that touches a security path gets the security label
  Given a PR whose changed files are exactly "<file>"
  When the security label step runs
  Then the step asks for the label "security" to be added
  Examples:
    | file |
    | packages/db/src/rls.ts |
    | packages/db/src/policies/rls-tickets.sql |
    | packages/db/migrations/0007_add_sla.sql |
    | apps/api/src/auth/session.ts |
    | apps/api/src/plugins/tenant-context.ts |
    | apps/api/src/realtime/rooms.ts |
    | apps/api/src/routes/inbound/postmark.routes.ts |
    | packages/realtime/src/sequence.ts |
    | packages/services/src/chat/send-message.ts |
    | packages/services/src/privacy/erase-contact.ts |
    | packages/email/src/send-email.ts |
    | packages/ai/src/gateway.ts |
    | apps/api/src/routes/uploads/presign.routes.ts |
    | apps/api/src/routes/webhooks/outbound.routes.ts |
    | apps/worker/src/jobs/webhooks/deliver.job.ts |
    | apps/api/src/routes/privacy/export.routes.ts |
    | apps/worker/src/jobs/privacy/erase.job.ts |
    | apps/worker/src/jobs/retention/purge-tickets.job.ts |

@INFRA-14a @unit
Scenario: A PR that touches no security path gets no label
  Given a PR whose changed files are "apps/web/src/app/page.tsx", "docs/guides/github-projects.md", "packages/db/src/schema/tickets.ts" and "packages/services/src/tickets/create-ticket.ts"
  When the security label step runs
  Then the step asks for no label to be added

@INFRA-14a @unit
Scenario: The security label is never removed by automation
  Given a PR that already has the label "security"
  And its changed files no longer touch any security path
  When the security label step runs
  Then the step asks for no label to be removed
  And the output says the label is kept

@INFRA-14a @unit @security
Scenario: PR text is data and never runs as a command
  Given a PR titled "x\"; touch INJECTED; #" whose body contains "$(touch INJECTED)" and "`touch INJECTED`"
  When the PR policy script reads the title and body from environment variables
  Then no file named INJECTED exists afterwards
  And the script reports its normal verdict for that text
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| PR policy check | Job `pr-policy` in `.github/workflows/pr-policy.yml`, logic in `scripts/pr-policy.mjs`. The status name is `pr-policy` so Mohsin can make it required (open question 1) |
| Closing line | A line of the body that starts with `Closes #` then digits. This is a subset of what the merge gate accepts, so a PR that passes the check never fails the gate on this point |
| `closes-not-first` | The gate takes the FIRST match of `(close[sd]?\|fix(e[sd])?\|resolve[sd]?)[[:space:]]+#[0-9]+` (case-insensitive) anywhere in the body. The check applies the same regex and requires that first match to be the closing line, so both read the same issue |
| Scenario table | Any line of the body containing the exact text `\| Scenario`, as the gate does (`grep -q '\| Scenario'`) |
| `todo-marker` | The body contains `TODO` or `TBD` (the gate refuses it too: `grep -Eq 'TODO\|TBD'`) |
| `title-id-mismatch`, `title-format` | For heads `story/`, `design/` and `adr/` the ID is read from the head with the gate's pattern `^(story\|design\|adr)/([A-Z]+-[0-9]+[a-z]?)-`. The title must match `^<ID>: .+`. The gate needs only the `<ID>:` prefix, so this is slightly stricter, which is the safe direction |
| `unknown-branch-kind` | A head that is neither one of the three gate kinds nor an exempt prefix. The gate would refuse to merge it, so the check says so early. Mohsin can answer "pass" instead (open question 3) |
| Exempt prefixes | `prd/`, `meta/`, `plan/`, `renovate/`, `dependabot/`. Mohsin merges these on GitHub, not through the gate, and they carry no story. Listed in `.github/pr-policy.json` |
| Body fixtures | Files `tests/infra/fixtures/INFRA-14a/bodies/<name>.md`. `complete` is the PR template filled in. `closes-mid-line` has "Closes #123" after other text on its line. `other-keyword-first` has "fixes #5" above "Closes #123" |
| Security paths | `.github/pr-policy.json` key `securityPaths`: the globs of CLAUDE.md rule 5 (brace group expanded to `chat` and `privacy`) plus the mapped globs below |
| Mapped globs, uploads | `apps/api/src/routes/uploads/**` (in CODEOWNERS today) |
| Mapped globs, webhooks | `apps/api/src/routes/webhooks/**`, `apps/worker/src/jobs/webhooks/**` (in CODEOWNERS today), `packages/services/src/webhooks/**` (repo-structure INT row) |
| Mapped globs, PRV | `apps/api/src/routes/privacy/**`, `apps/worker/src/jobs/privacy/**` (in CODEOWNERS today), `apps/worker/src/jobs/retention/**` (repo-structure PRV row). `packages/services/src/privacy/**` is already in the rule 5 list |
| Glob semantics | `**` matches zero or more directories, `*` matches within one path segment. So `packages/db/**/rls*` matches `packages/db/src/rls.ts` and `packages/db/src/policies/rls-tickets.sql`, but not files inside a folder named `rls` (open question 4) |
| Changed files | The PR's file list from the GitHub API (`GET /repos/{repo}/pulls/{n}/files`, paginated; a rename counts under both names) |
| Label `security` | Existing repo label (`docs/guides/github-projects.md`). The step adds it and never removes it |

## Checkable rules

- [ ] The workflow runs on `pull_request` with types `opened`, `edited`, `synchronize`, `reopened`, `ready_for_review`, branch `main`, with no path filter, so the required check can never stay pending (checked by: test `INFRA-14a.static` reading the YAML)
- [ ] Every `uses:` is a full 40-character commit SHA with a version comment, and every workflow has a top-level `permissions:` block (checked by: test `INFRA-14a.static`)
- [ ] The `pr-policy` job has `permissions: { contents: read }` only; the `security-label` job alone adds `pull-requests: write` and `issues: write` (the labels API needs both) and runs only when the PR head repository equals the base repository (checked by: test `INFRA-14a.static`)
- [ ] No workflow in the repository combines `pull_request_target` with a checkout of the PR head (checked by: test `INFRA-14a.static` over every file in `.github/workflows/`)
- [ ] No `${{ }}` that carries PR text (`github.event.pull_request.title`, `.body`, `.head.ref`, `.head.label`) appears inside a `run:` or `script:` block; such values reach the script only through `env:` (checked by: test `INFRA-14a.static`)
- [ ] A per-PR `concurrency` group with `cancel-in-progress: true`, so the latest edit wins (checked by: test `INFRA-14a.static`)
- [ ] The constants in `.github/pr-policy.json` and `scripts/pr-policy.mjs` (closing regex, scenario table text, TODO/TBD, head pattern) equal those in `scripts/merge-gate.sh` (checked by: test `INFRA-14a.parity`, which reads the gate and fails if the gate changes without the check)
- [ ] Every glob in the rule 5 list of CLAUDE.md appears in `securityPaths` after brace expansion (checked by: test `INFRA-14a.parity`, which reads `CLAUDE.md`)
- [ ] The new tests run inside `pnpm verify` through the `test:infra-static` script, with no network and no GitHub (checked by: `pnpm verify`)
- [ ] After merge, one live smoke on a throwaway PR shows the check failing on a bad body, passing after an edit, and the label appearing; the result is pasted in the PR (checked by: review)

## Work by lane

Order on the branch: test-engineer first (failing tests), then devops-engineer, then docs-writer.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | `scripts/pr-policy.mjs` (pure functions plus a thin CLI that reads title, body, head, labels and the changed-file list from environment variables and files); `.github/pr-policy.json`; `.github/workflows/pr-policy.yml` with two jobs, `pr-policy` (read-only) and `security-label`; the new test files added to the `test:infra-static` script; facts for docs-writer | all seven | `scripts/pr-policy.mjs`, `.github/pr-policy.json`, `.github/workflows/pr-policy.yml`, root `package.json` (scripts only) |
| test-engineer (first on the branch) | The failing tests: unit tests of the script against body fixtures and file lists; the static test of the YAML; the parity test; `docs/stories/INFRA-14a.md` | all seven (tests) | `tests/infra/INFRA-14a.*.test.mjs`, `tests/infra/fixtures/INFRA-14a/**`, `docs/stories/INFRA-14a.md` |
| docs-writer | The Actions row and a short "PR checks" section in the GitHub guide; the `docs/ops/` page | none | `docs/guides/github-projects.md`, `docs/ops/` |

## Interfaces

- Tables: none
- Endpoints: GitHub REST `GET /repos/{owner}/{repo}/pulls/{n}/files` and `POST /repos/{owner}/{repo}/issues/{n}/labels`, called with `gh api` and the job's `GITHUB_TOKEN`
- Socket events: none
- Ticket events: none
- Jobs and webhooks: workflow `pr-policy` (event `pull_request`), jobs `pr-policy` and `security-label`
- Files read: `.github/pr-policy.json` (keys `exemptPrefixes`, `securityPaths`)
- ADRs to read: 0001 (supply chain: pinned actions, Renovate)

## Security and privacy

- Personal data touched: none. PR titles and bodies are public text on a public repository
- Abuse cases:
  - A PR title or body crafted to run a command in the runner → scenario "PR text is data and never runs as a command" and the `${{ }}` Checkable rule
  - `pull_request_target` with the PR head checked out would give PR code a write token and secrets → the Checkable rule over every workflow file; this story uses plain `pull_request`
  - A fork PR touching `packages/db/migrations/**` is not labelled, because a fork token is read-only → the label job is skipped for forks with a visible notice. The merge gate merges only `story|design|adr` branches, and Mohsin reads any fork PR himself; see open question 2
  - A PR edits `scripts/pr-policy.mjs` or the workflow so that it passes its own check → `/.github/` is in CODEOWNERS; `scripts/pr-policy.mjs` is not, see open question 5
  - An action tag moved under us → every third-party action pinned to a full commit SHA. The story prefers the preinstalled `gh` CLI, so it adds at most `actions/checkout`, already pinned in `verify.yml`
  - No secrets reach fork PRs → 14a uses no secret at all, only the per-run `GITHUB_TOKEN`
- Security review: recommended, yes. Workflows are CODEOWNERS paths, so Mohsin approves them anyway; the review is for the injection and token-scope points above. If Mohsin agrees, the PR carries the `security` label

## Test approach

- Fixtures and seed data: body fixtures under `tests/infra/fixtures/INFRA-14a/bodies/` (the PR template filled in, plus one broken variant per rule) and a JSON file of changed-file lists. No real PR data, no real names; example IDs use `INFRA-99`
- Tests use Node's built-in runner (`node --test`), like `tests/infra/INFRA-03.*.test.mjs`, so no new dependency. They call the script's exported functions and, for the injection scenario, its CLI with hostile environment values in a temp directory
- `actionlint` is not in the repository and not installed on the Mac mini. Adding it is open question 6. Until it is answered, the static test covers the rules above and `pnpm verify` does not lint workflow syntax
- @perf, @eval: none

**Non-functional links:** none found for CI hygiene (PRD section 18 not re-read for this draft; the orchestrator confirms). Supply-chain intent is ADR 0001
**Out of scope:** board and `blocked` label automation (INFRA-14b); checking that the issue in `Closes #<n>` is open and that its title starts with the ID (the gate does this with the API); making `pr-policy` a required check in the ruleset (Mohsin, open question 1); removing the `security` label; labelling for "anything that reads or writes personal data" (a reviewer's judgement, stays manual); `verify.yml`, `codeql.yml` and `secret-scan.yml`; any change to `scripts/merge-gate.sh`, `CLAUDE.md` or CODEOWNERS
**Depends on:** #260 (INFRA-03, PR #261, about to merge)
**Open questions:**
1. Make `pr-policy` a required check in the `main` ruleset? (a) Yes, after its first successful run. (b) No, advisory only. Recommend (a): the gate already refuses the same things, so nothing new is blocked, and a bad PR is stopped earlier. Mohsin does this in Settings, Rules, Rulesets. Not blocking the story
2. Fork PRs. (a) `pull_request` only, label job skipped for forks with a notice. (b) `pull_request_target` with no checkout, API only. Recommend (a): there are no outside contributors yet, and (b) is the pattern that is easiest to get wrong. Not blocking
3. Unknown branch kinds such as `fix/typo`. (a) Fail with `unknown-branch-kind`, as the gate does. (b) Pass. Recommend (a); add a prefix to `exemptPrefixes` when a new kind is wanted. Not blocking
4. `packages/db/**/rls*` does not match files inside a folder named `rls/`. (a) Keep CLAUDE.md's text verbatim. (b) Also match `packages/db/**/rls*/**`, and the orchestrator amends CLAUDE.md in a `meta/*` PR. Recommend (b). The story ships (a) and adds the extra glob only if Mohsin says yes. Not blocking
5. Add `/scripts/pr-policy.mjs` to CODEOWNERS so a PR cannot weaken its own check unseen? (a) Yes; Mohsin adds the line, because agents cannot edit CODEOWNERS. (b) Put the logic inline in the YAML. (c) Accept the risk. Recommend (a): one extra approval on a file that rarely changes. Blocking only for making the check required, not for the build
6. Add `actionlint` (a static binary, downloaded with a checksum like gitleaks in `secret-scan.yml`) as a `verify` step? (a) Yes, in a separate small PR. (b) Later. Recommend (a). Not blocking
7. Globs that cannot be fixed yet. Uploads, webhooks and PRV are mapped above from CODEOWNERS and the repo-structure map. Still unmapped: `apps/api/src/routes/conversations` (PRV-06 delete-one sits beside other conversation routes), the webhook payload schemas in `packages/api-spec/src/schemas/webhook*`, and three CODEOWNERS paths that rule 5 does not name (`apps/api/src/routes/ai/`, `apps/worker/src/jobs/ai/`, `apps/worker/src/jobs/email/`). Recommend adding the three CODEOWNERS paths now (Mohsin already approves them) and leaving the other two to the stories that create the code. Not blocking
**Docs impact:** `docs/guides/github-projects.md` (Actions row in the table, a short "PR checks" section, and the line saying the orchestrator applies `security` by hand); a `docs/ops/` page, written by docs-writer from the devops-engineer's facts
**Test mapping:** all in `tests/infra/`, run by `test:infra-static`. Interface the developer builds: header of `INFRA-14a.policy.test.mjs`. Scenario 1 (complete story PR passes) → `INFRA-14a.policy.test.mjs` › "A complete story PR passes the policy check". Scenario 2 (Outline, 9 of 9 rows) → same file › "A PR that breaks a rule fails and the message names the rule", one test per row, named by head, title, body fixture and rule. Scenario 3 (exempt, 5 of 5 rows) → same file › "Branches that carry no story are exempt". Scenario 4 (security label, 18 of 18 rows) → same file › "A PR that touches a security path gets the security label". Scenario 5 (no label) → same file › "A PR that touches no security path gets no label". Scenario 6 (label never removed) → same file › "The security label is never removed by automation". Scenario 7 (PR text is data) → same file › "PR text is data and never runs as a command". Extra tests in the same file: CRLF bodies, empty body, several broken rules at once, glob semantics, CLI exit codes. Checkable rules: workflow shape, pinned actions, permissions, `${{ }}` in `run:`, `pull_request_target`, concurrency and the `test:infra-static` wiring → `INFRA-14a.static.test.mjs`; gate constants, rule 5 globs, mapped globs and exempt prefixes → `INFRA-14a.parity.test.mjs`. Fixtures: `tests/infra/fixtures/INFRA-14a/`. The live smoke on a throwaway PR is checked by review.
