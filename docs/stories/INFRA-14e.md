Issue: #274

# INFRA-14e The PR check passes changelog and design PRs, and refuses code hidden on those branches

Status: Ready (orchestrator Definition of Ready check, 13 Dec 2026). Split from INFRA-14c on Mohsin's decision of 13 Dec 2026: ship this first, as its own small story. Follow-up to INFRA-14a (PR #265, merged at `39aac25`).
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: S
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: BUILD-PLAN P0; `CLAUDE.md` rules 1, 5 and "Pull requests"; `docs/stories/INFRA-14a.md`; `docs/ops/pr-policy.md`; ADR 0001 (supply chain)
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer, docs-writer
Security review: yes (the story decides which PRs skip the body checks, and `.github/` is code-owned by Mohsin; see Security and privacy)

## Story

As Mohsin, I want the PR check to pass changelog and design PRs and to refuse any code that arrives on such a branch, so that a red check means a real problem and a `docs/` branch cannot be used to skip the closing line and the scenario table.

## Context

The `pr-policy` check fails every changelog PR (#266, #273) with `unknown-branch-kind`, and the red check has started to look normal. A plain exemption of the prefixes `docs/` and `design/` would stop that, but it would also let code ride in on a `docs/` branch with no `Closes #` line and no scenario table. So the exemption holds only when every changed file is `CHANGELOG.md` or sits under `docs/`. Everything else keeps the 14a rules. Nothing here adds a credential or a dependency.

## Acceptance criteria

```gherkin
@INFRA-14e @unit
Scenario Outline: A docs or design branch that changes only the changelog and docs is exempt
  Given a PR from head "<head>" to main whose body has no closing line and no scenario table
  And its changed files are exactly "<files>"
  And the file list is complete
  When the PR policy check runs
  Then the check passes
  And the output says the PR is exempt because of the prefix "<prefix>"
  Examples:
    | head                    | files                                                     | prefix  |
    | docs/changelog-arch-04b | CHANGELOG.md                                              | docs/   |
    | docs/changelog-20261213 | CHANGELOG.md, docs/ops/pr-policy.md                       | docs/   |
    | docs/INFRA-05-changelog | CHANGELOG.md                                              | docs/   |
    | docs/guides-rename      | docs/guides/new.md (renamed from docs/guides/old.md)      | docs/   |
    | design/glossary         | docs/design/glossary.md, docs/design/theme.css            | design/ |

@INFRA-14e @unit @security
Scenario Outline: Any other changed file on an exempt branch fails and the first one is named
  Given a PR from head "<head>" to main whose body has no closing line and no scenario table
  And its changed files are, in this order, "<files>"
  And the file list is complete
  When the PR policy check runs
  Then the check fails with the rule id "exempt-branch-touches-code"
  And the failure message names the first offending path "<path>"
  And no line of the output starts with "::"
  Examples:
    | head                    | files                                                        | path                      |
    | docs/changelog-20261213 | CHANGELOG.md, scripts/pr-policy.mjs, apps/api/src/auth/session.ts | scripts/pr-policy.mjs |
    | docs/changelog-20261213 | .github/workflows/verify.yml                                 | .github/workflows/verify.yml |
    | design/glossary         | docs/design/glossary.md, apps/web/src/app/page.tsx           | apps/web/src/app/page.tsx |
    | docs/guides-move        | docs/guides/new.md (renamed from apps/web/guide.md)          | apps/web/guide.md         |
    | docs/notes              | Docs/notes.md                                                | Docs/notes.md             |
    | docs/notes              | docs-old/notes.md                                            | docs-old/notes.md         |
    | docs/changelog-x        | packages/db/CHANGELOG.md                                     | packages/db/CHANGELOG.md  |
    | docs/notes              | docs/ok.md, newline-name                                     | newline-name              |

@INFRA-14e @unit @security
Scenario Outline: A file list that GitHub cut short is never read as docs-only
  Given a PR from head "docs/changelog-20261213" to main whose body has no closing line and no scenario table
  And GitHub says the PR has <total> changed files
  And the file list holds <listed> entries, every one of them CHANGELOG.md or under docs/
  When the PR policy check runs
  Then the check <result>
  And the output contains "<text>"
  Examples:
    | total | listed | result | text                                 |
    | 3001  | 3000   | fails  | file-list-truncated                  |
    | 12    | 7      | fails  | file-list-truncated                  |
    | 3000  | 3000   | passes | exempt because of the prefix "docs/" |
    | 12    | 12     | passes | exempt because of the prefix "docs/" |

@INFRA-14e @unit
Scenario Outline: A head that carries a story ID, or is not an exempt kind, keeps the story rules
  Given a PR from head "<head>" to main titled "<title>" whose body has no closing line and no scenario table
  And its changed files are exactly "CHANGELOG.md"
  And the file list is complete
  When the PR policy check runs
  Then the check fails with the rule id "<rule>"
  Examples:
    | head                           | title                           | rule                |
    | design/ARCH-04b-design-md-v1-r2 | ARCH-04b: DESIGN.md version one | missing-closes      |
    | story/INFRA-99-example         | INFRA-99: Example               | missing-closes      |
    | fix/typo                       | Fix a typo                      | unknown-branch-kind |
    | Docs/changelog                 | Update the changelog            | unknown-branch-kind |
    | docsy/changelog                | Update the changelog            | unknown-branch-kind |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Docs-only exemption | A PR whose head starts with `docs/` or `design/`, does not carry a story ID, and changes only `CHANGELOG.md` (the repository root file) or files whose path starts with `docs/`. It is held in `.github/pr-policy.json` under a new key `docsOnlyExempt`: `headPrefixes` (`docs/`, `design/`), `files` (`CHANGELOG.md`), `folders` (`docs/`). `docs/` and `design/` are not added to `exemptPrefixes`, because that list exempts a head whatever it changes |
| Carries a story ID | The head matches the 14a gate pattern `^(story\|design\|adr)/([A-Z]+-[0-9]+[a-z]?)-` (`HEAD_SOURCE`). So `design/ARCH-04b-design-md-v1-r2` carries one and is held to the story rules first, as in 14a. `docs/INFRA-05-changelog` does not match the pattern (the gate accepts no `docs/` head), so it is exempt when its files are docs-only |
| Other exempt prefixes | `prd/`, `meta/`, `plan/`, `renovate/`, `dependabot/` stay exactly as in 14a: exempt whatever they change, and they need no file list |
| Path comparison | Case-sensitive and whole-prefix: `Docs/notes.md` and `docs-old/notes.md` are not under `docs/`; `packages/db/CHANGELOG.md` is not the root `CHANGELOG.md`. An exemption relaxes a check, so the stricter reading wins |
| `<files>` notation | Paths in the order the GitHub API lists them. `x (renamed from y)` is one API entry that holds two names: the current name `x` first, then the previous name `y`. The check reads both names, so moving a file out of `apps/` into `docs/` is not docs-only |
| First offending path | The first name, in the order above, that is neither `CHANGELOG.md` nor under `docs/` |
| `exempt-branch-touches-code` | New rule id, added to `RULE_IDS` and to the explanations in `scripts/pr-policy.mjs`. The message holds the fixed wording, then the first offending path inside double quotes, written as a JSON string (control characters and line feeds appear as `\n` and similar), on a line that starts with the fixed text `- exempt-branch-touches-code:`. So no line of the output can begin with `::` |
| `newline-name` | A file name that holds a real line feed: `apps/x`, a line feed, then `::warning::y`. The entries file holds one JSON object per API entry, so a name like this stays one entry. The expected output shows it as `"apps/x\n::warning::y"` |
| Entries file | A file with one JSON object per line and one line per API entry: `{"name": "<current name>", "previous": "<previous name or null>"}`. Written by the workflow with `gh api --paginate` and `--jq`; read by the script from `PR_CHANGED_ENTRIES_PATH` |
| `<total>` | The `changed_files` number in the PR event payload, passed as `PR_CHANGED_FILES_TOTAL` |
| `<listed>` | The number of lines in the entries file: one per API entry, never per name |
| The file list is complete | `<listed>` equals `<total>` |
| `file-list-truncated` | Rule id printed when `<listed>` is lower than `<total>`. The PR API returns at most 3,000 entries (GitHub documentation, "List pull requests files"), so 3,001 files give 3,000 entries. With 3,000 of 3,000 the list is complete and the names decide. A list can also be short for other reasons (a failed page), so the rule is "listed lower than total", not "listed equals 3,000" |
| Exempt output text | `pr-policy: exempt because of the prefix "<prefix>" (docs-only: every changed file is CHANGELOG.md or under docs/).` It contains the 14a wording `exempt because of the prefix "<prefix>"`, so the 14a rows keep passing |
| Story-rule rows | In the last Outline the body is bare, so the story rules report `missing-closes` (and `missing-scenario-table`; the row checks the id named). `Docs/changelog` and `docsy/changelog` fail `unknown-branch-kind` because neither starts with the exact prefix `docs/` |

## Checkable rules

- [ ] `.github/pr-policy.json` has `docsOnlyExempt` as defined above, and `exemptPrefixes` is still exactly the five 14a prefixes, with no `docs/` and no `design/` (checked by: test `INFRA-14e.static`)
- [ ] The 14a exempt rows (`prd/`, `meta/`, `plan/`, `renovate/`, `dependabot/`) still pass with no file-list input set at all, and a `plan/` head that changes code still passes (checked by: the unchanged 14a rows, and one added row in `INFRA-14e.policy`)
- [ ] On a `docs/` or `design/` head without an ID, a missing or non-numeric `PR_CHANGED_FILES_TOTAL`, a missing or unreadable entries file, an entries line that is not valid JSON, an entries line that is valid JSON but not an object with a string `name` and a `previous` that is a string or null, or more entries than `PR_CHANGED_FILES_TOTAL` ends the command with exit code 2, never with a pass (wrong shape and too many entries added by the orchestrator, 14 Dec 2026, from test-engineer's Mode 1 questions 3 and 5). Story heads and the other exempt prefixes ignore these inputs (checked by: test `INFRA-14e.policy`)
- [ ] In `pr-policy.yml` the `pr-policy` job lists the PR's files with `gh api --paginate`, holds the token on that one step and on no step that runs the script, and passes `PR_CHANGED_FILES_TOTAL` and `PR_CHANGED_ENTRIES_PATH` through `env:`. A failed listing step turns the job red (checked by: test `INFRA-14e.static` with a good and a bad fixture)
- [ ] The `pr-policy` job's permissions are `contents: read` plus `pull-requests: read`, or `contents: read` alone if the pre-merge smoke shows the listing works without it. The 14a assertion that pins "`contents: read` only" is updated to this, not deleted (checked by: test `INFRA-14e.static`, review of the smoke, and `git diff` of `tests/infra/INFRA-14a.static.test.mjs`)
- [ ] The script still spawns no process and evaluates no text (the 14a grep), and its header comment names the one exception to "output never repeats PR text": the offending path in `exempt-branch-touches-code`, JSON-quoted (checked by: the 14a static grep, and review)
- [ ] The new tests run inside `pnpm verify` through `test:infra-static` (checked by: `pnpm verify`)
- [ ] `docs/ops/pr-policy.md` lists the docs-only rule, the two new rule ids and the 3,000-entry limit (checked by: review)
- [ ] Before merge, one smoke on a throwaway draft PR from `docs/smoke-14c-a` that carries the new workflow, one changed `CHANGELOG.md` and one file `scripts/smoke.txt`: the check is red with `exempt-branch-touches-code` naming `scripts/smoke.txt`. After removing that file with a new commit, the check is green. The result is pasted in the PR (checked by: review)
- [ ] After merge, PR #273 is brought up to date (close and reopen it, or push a commit, so GitHub builds a fresh merge commit; a plain re-run of the old run may reuse the old workflow) and its `pr-policy` check is green, or the next changelog PR shows `pr-policy` green (checked by: review, in the orchestrator's merge note)

## Work by lane

Order on the branch: test-engineer first (failing tests), then devops-engineer, then docs-writer.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | In `scripts/pr-policy.mjs`: the docs-only branch of `checkPr`, the two new inputs of the `check` command, `exempt-branch-touches-code` and `file-list-truncated` in `RULE_IDS` and the explanations, the amended header comment. In `.github/pr-policy.json`: `docsOnlyExempt`. In `.github/workflows/pr-policy.yml` (needed: the check job has no file list today): the listing step and the two `env:` values in the `pr-policy` job, and its permissions. In root `package.json` (scripts only): `tests/infra/INFRA-14e.*.test.mjs` added to `test:infra-static`. The pre-merge smoke. Facts for docs-writer | all four | `scripts/pr-policy.mjs`, `.github/pr-policy.json`, `.github/workflows/pr-policy.yml`, root `package.json` (scripts only), `tests/infra/INFRA-14a.policy.test.mjs` (only the assertion that pins `RULE_IDS`, widened from seven to nine ids; orchestrator, 14 Dec 2026), `tests/infra/INFRA-14e.shape.test.mjs` (new: the wrong-shape and too-many-entries exit-2 cases), `docs/stories/INFRA-14e.md` (this row and Checkable rule 3 only) |
| test-engineer (first on the branch) | The failing tests and fixtures; the update of the one 14a assertion that pins the `pr-policy` job's permissions; `docs/stories/INFRA-14e.md` | all four (tests) | `tests/infra/INFRA-14e.*.test.mjs`, `tests/infra/fixtures/INFRA-14e/**`, `tests/infra/INFRA-14a.static.test.mjs` (only the permissions assertion), `docs/stories/INFRA-14e.md` |
| docs-writer | `docs/ops/pr-policy.md`: the exempt list (prefixes, and the docs-only rule with an example of each outcome), the new rule ids in the table, the 3,000-entry limit | none | `docs/ops/pr-policy.md` |

## Interfaces

- Tables: none
- Endpoints: GitHub REST `GET /repos/{owner}/{repo}/pulls/{n}/files`, already used by the label job in 14a; no new endpoint
- Socket events: none
- Ticket events: none
- Jobs and webhooks: workflow `pr-policy`, job `pr-policy` gains one listing step; no new trigger type
- Environment of `node scripts/pr-policy.mjs check`, two additions: `PR_CHANGED_FILES_TOTAL` (an integer) and `PR_CHANGED_ENTRIES_PATH` (the entries file). INFRA-14c reuses both names, with the same meaning, for the `label` command
- Function: `checkPr({ title, body, head, policy, changedEntries, changedFilesTotal })` returns the 14a result shape. Both new arguments are read only when the head is a docs-only candidate; otherwise they may be `undefined`
- Files read: `.github/pr-policy.json` (new key `docsOnlyExempt`)
- ADRs to read: 0001 (supply chain: pinned actions, Renovate)

## Security and privacy

- Personal data touched: none. PR text and file names are public
- Abuse cases:
  - Code slipped in on a `docs/` or `design/` branch to skip the closing line and the scenario table → scenario "Any other changed file on an exempt branch fails"
  - A file moved out of a code folder into `docs/`, so only its new name looks safe → the rename rows of the same scenario
  - A look-alike path (`Docs/`, `docs-old/`, a nested `CHANGELOG.md`) → the same scenario
  - A file list cut at 3,000 entries hiding a code file past the cut → scenario "A file list that GitHub cut short"
  - A file name that carries a line feed and a `::` line, to forge a workflow command in the log → the `newline-name` row, and the rule that the path is JSON-quoted
  - A story-ID head that borrows the exemption → last scenario
  - A PR that edits `scripts/pr-policy.mjs` or the workflow to turn the check green: the `pr-policy` job runs the PR's own copy, as in 14a. Not closed here (open question 3). The check is not a required check, and `.github/` changes need Mohsin's approval under CODEOWNERS
- Security review: yes. The `security` label is added to this PR by hand, because `main` does not yet list `.github/workflows/**` and `scripts/pr-policy.mjs` as security paths (INFRA-14d closes that). Mohsin approves under CODEOWNERS (`/.github/`)

## Test approach

- Fixtures and seed data: entries files as JSON lines and body fixtures under `tests/infra/fixtures/INFRA-14e/`; one good and one bad workflow sample for the listing step. No real PR data; example IDs use `INFRA-99`
- Tests use Node's built-in runner (`node --test`), no new dependency, no network: `INFRA-14e.policy.test.mjs` for the four scenarios and the exit-code rule, `INFRA-14e.static.test.mjs` for the policy file, the workflow and the `package.json` rules
- The permissions rule and the Checkable smoke rules are proved only on GitHub, because no local test shows what the token may do
- @perf, @eval: none

**Non-functional links:** none found for CI hygiene (PRD section 18 not re-read for this draft; the orchestrator confirms). Supply-chain intent is ADR 0001
**Out of scope:** the security label step, its `unlabeled` trigger, the 3,000-entry cap and letter case in the label step (INFRA-14c); the fork notice and the workflow expression allow-list (INFRA-14c); adding paths to `securityPaths` (INFRA-14d); changing `CLAUDE.md`, CODEOWNERS or `scripts/merge-gate.sh` (the gate still refuses `docs/` and ID-less `design/` heads, so Mohsin merges those on GitHub, as with `prd/`, `meta/` and `plan/`); making `pr-policy` a required check (Mohsin); running the check from the base commit (open question 3); Dependabot (Renovate is the updater)
**Depends on:** INFRA-14a, merged as PR #265 (issue #262)
**Open questions:**
1. The ID. The gate pattern `^(story|design|adr)/[A-Z]+-[0-9]+[a-z]?-` allows one lower-case letter, so the branch `story/INFRA-14e-<slug>` parses as story `INFRA-14c`: the title would have to read `INFRA-14c: ...`, and the gate's story lookup would meet the other half of the split. Recommend a fresh ID, `INFRA-14e` (14a to 14d are taken), and renaming this file, the tags and the test names before test-engineer starts. Blocking, and cheap to fix now
2. The failure message names a file name, which 14a's rule "output never repeats PR text" forbids. (a) Name it, JSON-quoted, on a line that starts with fixed text, as specified; the 14a assertion that checks for repeated PR text is narrowed to this one rule. (b) Print only the count of offending files. Recommend (a): Mohsin asked for the first offending path, and the quoting closes the `::` risk. Not blocking
3. The `pr-policy` job runs the script and policy file from the PR, so a PR can edit them and turn its own check green. The label job already runs from the base commit. (a) Accept: the check is advisory, and `.github/` edits need Mohsin's approval. (b) Run the check from the base commit too, which would make a PR that changes the rules be judged by the old rules. Recommend (a) now; revisit when `pr-policy` becomes a required check. Not blocking
4. Does the listing step need `pull-requests: read`? The repository is public, so it may work without it; the smoke decides. Recommend trying `contents: read` alone first and adding `pull-requests: read` only on a refusal, with the refusal text in the PR. Not blocking
5. Strictness. A `docs/` PR that also edits a root file such as `README.md` fails. Recommend keeping it strict: add the file to `docsOnlyExempt.files` when a real case appears. Not blocking
**Docs impact:** `docs/ops/pr-policy.md` (the exempt list, the docs-only rule, the new rule ids, the 3,000-entry limit)
**Test mapping:** scenarios 1 to 4 → `tests/infra/INFRA-14e.policy.test.mjs`, one test per Examples row, named `@INFRA-14e <scenario title>: <row>` (5, 8, 4 and 5 rows); exit-code and ignored-input rules, the added `plan/` row and the five 14a prefixes without a file list → the same file, describes "The CLI reads the file list and refuses bad inputs" and "The other exempt prefixes stay exempt"; policy key, workflow listing step with good and bad fixtures, script header and `test:infra-static` → `tests/infra/INFRA-14e.static.test.mjs`; permissions assertion updated in `tests/infra/INFRA-14a.static.test.mjs`

## Definition of Ready (13 Dec 2026, draft author's ticks; the orchestrator confirms)

- [x] Story follows the template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged (INFRA-14a, PR #265)
- [x] Size is S with 4 scenarios
- [x] Owner agent is confirmed (orchestrator, 13 Dec 2026), and Work by lane lists every agent and path the story needs (done)
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered (orchestrator, 13 Dec 2026: question 1, the ID is INFRA-14e because the gate allows one lower-case letter; question 2, name the path as a JSON-quoted string on a fixed-prefix line, as recommended; question 3, accepted while pr-policy is advisory, must be fixed before it becomes a required check)
