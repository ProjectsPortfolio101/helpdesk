Issue: #263

# INFRA-14b GitHub moves board cards and clears `blocked` by itself

Status: Ready, 14 Dec 2026 (orchestrator's Definition of Ready check; open questions 1 to 4 decided, 5 is proved by the live smoke). Issue #263. Split from INFRA-14. The board credential exists (Mohsin, 13 Dec 2026: GitHub App, variable `BOARD_APP_CLIENT_ID`, secret `BOARD_APP_PRIVATE_KEY`).
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: BUILD-PLAN P0; `docs/guides/github-projects.md` (board and automations); `scripts/board.sh`; ADR 0001 (supply chain)
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer, docs-writer
Security review: yes (the story holds a credential that can write to the organisation's projects; see Security and privacy)

## Story

As Mohsin, I want GitHub to move story cards on the "Helpdesk build" board and clear the `blocked` label by itself, so that nobody has to move cards by hand and the Needs Mohsin column is always true.

## Context

The orchestrator moves cards today with `scripts/board.sh`. GitHub's built-in project workflows already cover Backlog, Done and auto-add (see Definitions); they have no trigger for a draft or ready PR, for a label, or for a dependency closing. Those four rules need an Action, and an Action cannot write to an organisation project with the default `GITHUB_TOKEN`. Approved by Mohsin on 13 Dec 2026 as part of INFRA-14. The PR body check and security label are INFRA-14a.

## Acceptance criteria

```gherkin
@INFRA-14b @unit
Scenario Outline: A PR's draft state moves its linked issue
  Given issue #20 is on the board with Status "<current>"
  And a PR whose body has the line "Closes #20" and whose draft state is "<draft>"
  When the board automation runs for a PR event
  Then the automation sets the Status of issue #20 to "<target>"
  Examples:
    | current     | draft | target      |
    | Ready       | true  | In progress |
    | Backlog     | true  | In progress |
    | Ready       | false | In review   |
    | In progress | false | In review   |
    | In review   | true  | In progress |

@INFRA-14b @unit
Scenario Outline: A card the PR events must not touch stays where it is
  Given issue #20 is on the board with Status "<current>"
  And a PR whose body has the line "Closes #20" and whose draft state is "false"
  When the board automation runs for a PR event
  Then the automation makes no board change
  And the output says the card is protected because its Status is "<current>"
  Examples:
    | current      |
    | Needs Mohsin |
    | Done         |

@INFRA-14b @unit
Scenario: The needs-mohsin label moves the issue to Needs Mohsin
  Given issue #20 is on the board with Status "In review"
  When the label "needs-mohsin" is added to issue #20
  Then the automation sets the Status of issue #20 to "Needs Mohsin"

@INFRA-14b @unit
Scenario Outline: Nothing to move is not an error
  Given <situation>
  When the board automation runs for a PR event
  Then the automation makes no board change
  And the run ends successfully
  And the output names the reason "<reason>"
  Examples:
    | situation                                              | reason             |
    | a PR with no closing line                              | no-linked-issue    |
    | a PR whose linked issue is not on the board            | not-on-board       |

@INFRA-14b @unit
Scenario: Closing an issue clears blocked when every dependency is closed
  Given open issue #30 has the label "blocked" and the line "**Depends on:** #10, #11"
  And issue #10 has just closed and issue #11 is closed
  When the board automation runs for the closing of issue #10
  Then the automation removes the label "blocked" from issue #30

@INFRA-14b @unit
Scenario: Closing an issue keeps blocked while a dependency is still open
  Given open issue #30 has the label "blocked" and the line "**Depends on:** #10, #11"
  And issue #10 has just closed and issue #11 is open
  When the board automation runs for the closing of issue #10
  Then the automation removes no label
  And the output names issue #11 as the dependency still open

@INFRA-14b @unit @security
Scenario: Without the board credential the automation skips and does not fail
  Given the board credential is not available to the run
  When the board automation runs for a PR event
  Then the automation makes no board call
  And the run ends successfully
  And the output says the board credential is missing
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Board | Organisation project "Helpdesk build", project number 2 of organisation `ProjectsPortfolio101` (as in `scripts/board.sh`; overridable by repository variables `BOARD_OWNER` and `BOARD_NUMBER`) |
| Status values | `Backlog`, `Ready`, `In progress`, `In review`, `Needs Mohsin`, `Done`. The automation finds the Status field and each option ID by name at run time, exactly as `scripts/board.sh` does, so no ID is stored in the repository |
| Linked issue | The issue(s) a PR closes, read from GitHub's `closingIssuesReferences` for the PR, which comes from the `Closes #<n>` line |
| Draft state | The PR's draft flag read when the job runs, not the event that woke it. So events that arrive out of order still end on the right Status |
| PR event | Pull request `opened`, `reopened`, `converted_to_draft` or `ready_for_review` |
| Target Status | Draft PR gives `In progress`; PR ready for review gives `In review`. A PR opened ready for review is therefore `In review` at once (Mohsin, 14 Dec 2026, open question 2) |
| Protected Status | `Needs Mohsin` and `Done`. PR events never move a card out of them. The orchestrator or Mohsin does that (Mohsin, 14 Dec 2026, open question 3) |
| `needs-mohsin` rule | Issue event `labeled` with the label `needs-mohsin`; applies to issues only. Does nothing when the Status is `Done` |
| Dependencies | The `**Depends on:**` line of an issue body (story template). Every `#<number>` on that line is a dependency. `none` or no number means no dependency |
| Clear `blocked` | Remove the label `blocked` only from open issues that have it, name the closed issue on the `Depends on` line, and whose dependencies are all closed (a dependency "stubbed" but still open keeps the label, which is the safe direction) |
| Board credential | An installation token of the organisation's board GitHub App, minted per job with `actions/create-github-app-token` from repository variable `BOARD_APP_CLIENT_ID` and the secret `BOARD_APP_PRIVATE_KEY` of the GitHub environment `board`, whose deployment branches are limited to `main` (App created by Mohsin 13 Dec 2026, key moved 14 Dec 2026). App permissions: organisation Projects read and write; repository Issues and Pull requests read-only. Removing the `blocked` label uses the workflow's own `GITHUB_TOKEN` with `issues: write`, not the App |
| Built-in workflows that already cover rules | Item added to project → Backlog; Item reopened → Backlog; Item closed → Done; Pull request merged → Done; Auto-add (`is:issue label:story`). Enabled per `docs/guides/github-projects.md` section 4. Sources and dates in the Test approach section |

## Checkable rules

- [ ] Triggers: the PR job uses `pull_request_target` types `opened`, `reopened`, `converted_to_draft`, `ready_for_review`; `issues` types `labeled`, `closed` (checked by: test `INFRA-14b.static` reading the YAML)
- [ ] Every `uses:` is a full 40-character commit SHA with a version comment; every workflow has a top-level `permissions:` block; the default is `contents: read` (checked by: test `INFRA-14b.static`)
- [ ] The job that mints the App token and writes to the board runs only when the PR head repository equals the base repository, and the token is created in the job that needs it, not at workflow level (checked by: test `INFRA-14b.static`)
- [ ] Every job that mints the App token declares `environment: board`; the private key is a secret of the `board` environment, whose deployment branches are limited to `main` (Mohsin, 14 Dec 2026), so only workflow code already on `main` can reach it; no workflow in the repository reads `secrets.BOARD_APP_PRIVATE_KEY` in a job without `environment: board` (checked by: test `INFRA-14b.static`)
- [ ] The `pull_request_target` job never checks out, installs or runs anything from the PR head, and runs only when the head repository equals the base repository (fork PRs get no App token) (checked by: test `INFRA-14b.static`)
- [ ] In PR mode an issue that carries the `needs-mohsin` label is protected like the Needs Mohsin Status, checked again just before the write (checked by: test `INFRA-14b.decisions`)
- [ ] The unblock job runs only for a closed issue that carries the `story` label (checked by: test `INFRA-14b.static`)
- [ ] No write when the card already has the target Status; removing a `blocked` label that is already gone (HTTP 404) counts as done, not as a failure (checked by: test `INFRA-14b.decisions`)
- [ ] The label job has `issues: write` and nothing else beyond `contents: read`; it needs no board credential (checked by: test `INFRA-14b.static`)
- [ ] No workflow in the repository combines `pull_request_target` with a checkout of the PR head, and no PR or issue text (`title`, `body`, `head.ref`, label names) is interpolated with `${{ }}` inside `run:` or `script:`; it reaches the script through `env:` (checked by: test `INFRA-14b.static` over every file in `.github/workflows/`)
- [ ] The `pull_request_target` trigger is filtered to `branches: [main]`, and the job holding the App token also requires `github.event.pull_request.base.ref == github.event.repository.default_branch`, so the base-SHA checkout is always code already on `main` (checked by: test `INFRA-14b.static`)
- [ ] The script that runs is the base commit's copy, never the PR head's: the checkout uses the base SHA with `persist-credentials: false`, and the App token is passed through `env:` only to the steps that call the API, never to a checkout or install step (lesson from INFRA-14a) (checked by: test `INFRA-14b.static`)
- [ ] If the base checkout has no `scripts/board-automation.mjs` (the story's own PR, before it merges), the job writes a notice and ends successfully; no red check (checked by: test `INFRA-14b.static` and the PR's own run)
- [ ] Every `run:` step starts with `set -euo pipefail` (checked by: test `INFRA-14b.static`)
- [ ] A `concurrency` group per issue or PR number with `cancel-in-progress: true` (checked by: test `INFRA-14b.static`)
- [ ] The Status names in the script equal those `scripts/board.sh` accepts (checked by: test `INFRA-14b.parity`, which reads `scripts/board.sh`)
- [ ] The tests run inside `pnpm verify` through `test:infra-static`, with a fake API client and no network (checked by: `pnpm verify`)
- [ ] After the credential exists and the PR is merged, a live smoke on a throwaway issue and draft PR shows each of the four rules once, and the result is pasted in the PR (checked by: review)

## Work by lane

Order on the branch: test-engineer first (failing tests), then devops-engineer, then docs-writer.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | `scripts/board-automation.mjs` (pure decision functions plus a thin CLI that calls `gh api graphql` and `gh issue edit`); `.github/workflows/board.yml` with a PR job, a label job and an unblock job; the new tests added to `test:infra-static`; facts for docs-writer | all seven | `scripts/board-automation.mjs`, `.github/workflows/board.yml`, root `package.json` (scripts only) |
| test-engineer (first on the branch) | The failing tests with a fake API client; the static test of the YAML; the parity test with `scripts/board.sh`; `docs/stories/INFRA-14b.md` | all seven (tests) | `tests/infra/INFRA-14b.*.test.mjs`, `tests/infra/fixtures/INFRA-14b/**`, `docs/stories/INFRA-14b.md` |
| docs-writer | The one-time App setup steps, the table "A story's life on the board" (who moves each Status now), and the `docs/ops/` page | none | `docs/guides/github-projects.md`, `docs/ops/` |

## Interfaces

- Tables: none
- Endpoints: GitHub GraphQL (`closingIssuesReferences`, project items, `updateProjectV2ItemFieldValue`) and REST (`DELETE /repos/{repo}/issues/{n}/labels/blocked`, issue search by label)
- Socket events: none
- Ticket events: none
- Jobs and webhooks: workflow `board`, events `pull_request_target` and `issues`
- Secrets and variables the workflow reads: variable `BOARD_APP_CLIENT_ID`, secret `BOARD_APP_PRIVATE_KEY` (an environment secret of `board`; both exist); optional variables `BOARD_OWNER`, `BOARD_NUMBER`
- ADRs to read: 0001 (supply chain)

## Security and privacy

- Personal data touched: none. Issue and PR text is public on a public repository
- Abuse cases:
  - A fork PR tries to reach the App key → the key is a secret of the `board` environment, reachable only from workflow code on `main` (`pull_request_target` and `issues` events run the default branch's copy of the workflow, so a PR cannot edit the workflow that reads the key); fork PRs are kept out by the same-repository guard on the PR job; the App's organisation Projects permission covers every project in the organisation, so installing the App on one repository does not narrow it → scenario "Without the board credential the automation skips and does not fail" and the Checkable rules on the environment and the guard
  - `pull_request_target` plus checkout of PR code with the App key available → the PR job uses `pull_request_target` so that it runs `main`'s copy of the workflow; it never checks out, installs or runs anything from the PR head (it checks out the base SHA), and the Checkable rule forbids the combination in every workflow
  - Script injection through a PR title, body or label name → text reaches the script only through `env:`, never inline in `run:`; the same static test as 14a
  - The App token written to logs or left in the checkout → `actions/checkout` with `persist-credentials: false`, the token minted in the one step that uses it, expiring on its own after one hour
  - A stolen key writing to every project in the organisation → the App's organisation Projects permission covers every project in the organisation (installing it on one repository narrows only its repository permissions); the key is reachable only from `main`'s workflow file through the `board` environment, and Mohsin can revoke it in the App settings at once
  - A card pulled out of Needs Mohsin by a PR event, hiding it from Mohsin's daily check → scenario "A card the PR events must not touch stays where it is"
  - Pin every third-party action to a full commit SHA, including the App-token action (`actions/create-github-app-token`; devops-engineer resolves the SHA and checks the input names in its README at that SHA)
- Security review: recommended, yes (it holds a write credential). CODEOWNERS covers `/.github/`, so Mohsin approves it anyway; `scripts/board-automation.mjs` is not covered (see 14a open question 5)

## Test approach

- Fixtures and seed data: JSON fixtures for the project field list, issue bodies with `**Depends on:**` lines, and PR payloads; a fake API client that records calls and returns the fixtures. Issue numbers in the scenarios are made up. No real board data
- Tests use `node --test` like `tests/infra/INFRA-03.*.test.mjs`. No network. No new dependency
- What the built-in workflows cover (read on 13 Dec 2026): GitHub Docs, "Using the built-in automations" (https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/using-the-built-in-automations): Item closed → Done, Pull request merged → Done, Auto-close issue, Auto-archive items, and auto-add from a repository. The page describes no trigger for a PR being drafted or marked ready, none for a label, and none for a dependency closing. GitHub Docs, "Adding items automatically" (https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/adding-items-automatically): the auto-add filter takes `is:issue`, `is:pr`, `label:` and `is:draft`, and the Free plan allows one auto-add workflow. Auto-add only adds an item; it cannot change the Status of an existing one. The built-ins "Item added to project", "Item reopened" and "Pull request linked to issue" come from our own guide (`docs/guides/github-projects.md` section 4), not from the docs pages read today
- Credential facts (GitHub Docs, "Automating projects using Actions", read on 13 Dec 2026, https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions): "`GITHUB_TOKEN` is scoped to the repository level and cannot access projects". The page offers a GitHub App (recommended for organisation projects) or a classic personal access token with the `project` and `repo` scopes. For an App it says repository-level project permission is not enough: it needs read and write on organisation projects
- Native issue dependencies exist on GitHub ("blocked by" and "blocking", with `blockedBy` and `blocking` JSON fields in the `gh` CLI; GitHub Docs, "Creating issue dependencies", read on 13 Dec 2026). The page does not say closing an issue clears anything. This story keeps to the `**Depends on:**` text line because story files are pasted unchanged into issues (open question 4)
- @perf, @eval: none

**Non-functional links:** none (build tooling; no product requirement applies)
**Out of scope:** the PR body check and `security` label (INFRA-14a); moving a card when `needs-mohsin` is removed; setting Start and Target dates (`scripts/board.sh --dates` stays); adding issues to the board (the built-in auto-add does it); closing issues; changing the board's columns, views or built-in workflows; changing `scripts/board.sh` (the orchestrator keeps it as the manual fallback); creating the App, its key or the repository secret (Mohsin only); any change to CODEOWNERS or the ruleset
**Depends on:** none open (#260 INFRA-03 merged 13 Dec 2026; the App exists)
**Known risks:** the App token is the first write credential held by a workflow, so the security review checks the token's reach first; GitHub does not fire workflows for events caused by `GITHUB_TOKEN`, so a label removed by the unblock job wakes nothing (intended); open question 5 is proved only by the live smoke
**Open questions:**
1. Resolved 13 Dec 2026: option (a), the organisation GitHub App (Mohsin created it; names above).
2. Decided by Mohsin 14 Dec 2026: option (a). A PR opened already ready for review. Mohsin's rule says "opened" moves the card to In progress. Taken literally, a PR opened ready would sit in In progress and never reach In review, because `ready_for_review` does not fire. Options: (a) draft means In progress, ready means In review, whatever the event (this draft); (b) literal wording. Recommend (a). Not blocking
3. Decided by Mohsin 14 Dec 2026: option (a). Protect `Needs Mohsin` from PR events as well as `Done`? Options: (a) protect both (this draft); (b) protect only `Done`. Recommend (a): Mohsin's daily check is that column, and a pushed fix must not hide a card still waiting on him. The cost: after he answers, the orchestrator still moves that card out by hand, as today. Not blocking
4. Decided by Mohsin 14 Dec 2026: option (a). Dependencies from the text line or from GitHub's native "blocked by"? Options: (a) the `**Depends on:**` line (this draft); (b) native relationships, which need the orchestrator to set them when it creates issues; (c) both. Recommend (a) now and (b) as a later story if the orchestrator starts setting them. Not blocking
5. Does closing an issue by a merged PR fire the `issues` closed event for this workflow? I expect yes but have not seen it. The live smoke proves it; if it does not, the fallback is to also trigger on `pull_request` closed-and-merged. Not blocking
**Docs impact:** `docs/guides/github-projects.md` (table "A story's life on the board": Moved by changes for In progress, In review and Needs Mohsin; one-time App setup; the `blocked` label note); a `docs/ops/` page, written by docs-writer from the devops-engineer's facts
**Test mapping:** D = tests/infra/INFRA-14b.decisions.test.mjs, S = tests/infra/INFRA-14b.static.test.mjs, P = tests/infra/INFRA-14b.parity.test.mjs, C = tests/infra/INFRA-14b.client.test.mjs; every test name starts with @INFRA-14b. Scenario 1 (5 rows) → D "A PR's draft state moves its linked issue: Status <current>, draft <draft> -> <target>"; scenario 2 (2 rows) → D "A card the PR events must not touch stays where it is: Status <current>"; scenario 3 → D "The needs-mohsin label moves the issue to Needs Mohsin"; scenario 4 (2 rows) → D "Nothing to move is not an error: a PR with no closing line (no-linked-issue)" and "Nothing to move is not an error: a PR whose linked issue is not on the board (not-on-board)"; scenario 5 → D "Closing an issue clears blocked when every dependency is closed"; scenario 6 → D "Closing an issue keeps blocked while a dependency is still open"; scenario 7 → D "Without the board credential the automation skips and does not fail". Checkable rules → S: triggers (pull_request_target types, issues types, no plain pull_request); every uses pinned with version comment and top-level permissions (all workflows); default permissions; App token minted in the job; `environment: board` on every job that mints the token; the App private key read only in a job with `environment: board` (all workflows, never at workflow level); same-repository guard on the pull_request_target job; the pull_request_target trigger filtered to `branches: [main]` and the PR job's `base.ref == default_branch` condition (round 2; the INFRA-14a `base.sha` allowance depends on the same filter, tested in INFRA-14a.static); no checkout, install or run of the PR head under pull_request_target (all workflows); the unblock job runs only for a closed issue with the `story` label; the job that clears the label; base checkout with persist-credentials false; token only in env of API steps; missing-script notice; set -euo pipefail; concurrency; no PR text in run or script (all workflows); wiring into test:infra-static; P "the Status names in the script equal those scripts/board.sh accepts". Round-1 rules → D: "a PR event does not move an issue with the needs-mohsin label: Status <Backlog|Ready|In progress|In review|null>" (5 rows, each run with draft true and false), "the needs-mohsin label that appears between the first read and the write still protects the card", "without the label the card moves, and the labels were read again before the write", "a PR that closes two issues protects only the one that carries the label"; "a PR event makes no write when the card is already "In review" (draft false)" and "... "In progress" (draft true)", "the needs-mohsin label makes no write when the card is already in Needs Mohsin"; "removeLabel answering 404 ends the run successfully and the next issue is still cleared", "any other removeLabel failure still fails the run". The real `gh` client → C, through the injected exec: getProject (2 tests), getPullRequest (3, including dropping closing issues of other repositories), getBoardItem (3), "setStatus: every ID is sent as text with -f", "getIssue: a GET of the issue", "listOpenIssuesWithLabel: GET with --paginate and --jq" and "no issue is an empty list", "removeLabel: a DELETE with the label URL-encoded in the path", "removeLabel answering HTTP 404 ends successfully", "removeLabel answering any other error still fails", "a failed read carries the CLI message", "gh is started with an argument list and without a shell"
