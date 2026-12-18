Issue: #293
# INFRA-14f The PR check judges every PR with main's rules and the exact commit's files

Status: Ready check 14 Dec 2026 (orchestrator). Follow-up to INFRA-14e (issue #274, merged): closes the four low findings of the INFRA-14e security review, the one test gap from its QA review and the four code-review nits. MUST merge before `pr-policy` is made a required check, and before INFRA-14c (#270), whose text the orchestrator amends for the removed `check` inputs.
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: BUILD-PLAN P0; `CLAUDE.md` rules 1, 5 and "Pull requests"; `docs/stories/INFRA-14a.md`; `docs/stories/INFRA-14e.md`; `docs/ops/pr-policy.md`; ADR 0001 (supply chain)
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer, docs-writer
Security review: yes (the story decides which script and which file list judge a PR, and which PRs skip the body checks; `.github/` is code-owned by Mohsin; see Security and privacy)

## Story

As Mohsin, I want every PR to be judged by the rules and script that are on main, and by the files of the exact commit the check reports on, so that I can make `pr-policy` a required check and a PR cannot change its own judge or slip a file past it.

## Context

INFRA-14e's security review accepted four lows while the check was advisory. Once the check is required they matter: a PR can edit `scripts/pr-policy.mjs` or `.github/pr-policy.json` and turn its own check green, the file list is read from the PR's current state and not from the commit that started the run, a path such as `docs/../apps/x` passes a prefix test, and the offending path is printed with quoting that does not cover every form the runner reads. This story fixes those four, adds the one direct test QA asked for, and takes the four code nits. It adds no credential and no dependency; it removes a token from the `pr-policy` job. The workflow file itself still comes from the PR, so a PR that edits `.github/workflows/pr-policy.yml` can change the job; Mohsin's approval under CODEOWNERS (`/.github/`) is the control for that, and this story does not change it.

## Acceptance criteria

```gherkin
@INFRA-14f @unit @security
Scenario Outline: A changed name with a dot, empty or parent segment, a backslash or a control character is never docs-only
  Given a PR from head "docs/changelog-x" to main whose body has no closing line and no scenario table
  And its changed names are exactly "<name>"
  When the PR policy check runs
  Then the check fails with the rule id "exempt-branch-touches-code"
  And the failure message names the path "<shown>"
  Examples:
    | name                      | shown                     |
    | docs/../apps/web/page.tsx | docs/../apps/web/page.tsx |
    | docs/./notes.md           | docs/./notes.md           |
    | docs//notes.md            | docs//notes.md            |
    | docs/notes/               | docs/notes/               |
    | /docs/notes.md            | /docs/notes.md            |
    | docs\..\apps\x            | docs%5C..%5Capps%5Cx      |
    | docs/a<TAB>b.md           | docs/a%09b.md             |
    | docs/a<DEL>b.md           | docs/a%7Fb.md             |
    | docs/a<U+0085>b.md        | docs/a%C2%85b.md          |

@INFRA-14f @unit
Scenario Outline: A name that only looks odd is still docs-only
  Given a PR from head "docs/changelog-x" to main whose body has no closing line and no scenario table
  And its changed names are exactly "<name>"
  When the PR policy check runs
  Then the check passes
  And the output says the PR is exempt because of the prefix "docs/"
  Examples:
    | name                |
    | docs/.hidden.md     |
    | docs/..notes.md     |
    | docs/a...b.md       |
    | docs/guide-é.md     |

@INFRA-14f @unit @security
Scenario Outline: The first offending path is printed percent-encoded
  Given a PR from head "docs/notes" to main whose body has no closing line and no scenario table
  And its changed names are, in this order, "docs/ok.md" and "<name>"
  When the PR policy check runs
  Then the check fails with the rule id "exempt-branch-touches-code"
  And the failure message names the path "<shown>"
  And no line of the output starts with "::"
  And the output holds no line feed except between lines of the fixed output format
  Examples:
    | name                      | shown                                  |
    | scripts/pr-policy.mjs     | scripts/pr-policy.mjs                  |
    | apps/x<LF>::warning::y    | apps/x%0A%3A%3Awarning%3A%3Ay          |
    | apps/x::warning::y        | apps/x%3A%3Awarning%3A%3Ay             |
    | apps/a<U+2028>b.ts        | apps/a%E2%80%A8b.ts                    |
    | apps/é.ts                 | apps/%C3%A9.ts                         |
    | apps/a b.ts               | apps/a%20b.ts                          |
    | apps/100%.ts              | apps/100%25.ts                         |
    | apps/<U+1F600>.ts         | apps/%F0%9F%98%80.ts                   |

@INFRA-14f @unit
Scenario Outline: The names file is read as NUL-separated names
  Given a PR from head "docs/changelog-x" to main whose body has no closing line and no scenario table
  And the names file holds "<content>"
  When the PR policy check runs
  Then the check <result>
  And the output contains "<text>"
  Examples:
    | content                                                         | result | text                                       |
    | CHANGELOG.md<NUL>docs/ok.md<NUL>                                | passes | exempt because of the prefix "docs/"       |
    | docs/ok.md<NUL>apps/x<LF>::warning::y<NUL>                      | fails  | "apps/x%0A%3A%3Awarning%3A%3Ay"            |
    | CHANGELOG.md<NUL>docs/guides/new.md<NUL>apps/web/guide.md<NUL>  | fails  | "apps/web/guide.md"                        |
    | (no bytes at all)                                               | passes | exempt because of the prefix "docs/"       |
    | docs/ok.md<NUL><NUL>                                            | fails  | exempt-branch-touches-code: the first offending path "" |

@INFRA-14f @unit @security
Scenario Outline: A direct call with unusable names throws and never passes
  Given the function checkPr is called with head "docs/changelog-x" and the changed names <names>
  When the function runs
  Then it throws a usage error with the text "the changed-file names must be a list of strings"
  Examples:
    | names                |
    | undefined            |
    | null                 |
    | the string "docs/a.md" |
    | [1]                  |
    | [null]               |
    | ["docs/a.md", {}]    |

@INFRA-14f @security
Scenario: A PR that rewrites the policy script is still judged by main's copy
  Given a draft PR from head "docs/smoke-14f-b" to main
  And it changes CHANGELOG.md and replaces scripts/pr-policy.mjs with a copy that always exits with code 0
  When the pr-policy workflow runs on it
  Then the check is red with the rule id "exempt-branch-touches-code"
  And the failure message names the path "scripts/pr-policy.mjs"
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Main's copy, the base commit | The commit in `github.event.pull_request.base.sha`, the tip of main when the event fired. The workflow checks it out and runs `scripts/pr-policy.mjs check` and reads `.github/pr-policy.json` from there, never from the PR. A PR that changes either file is judged by the old version, and the new version judges the PRs after it. This is the lesson of INFRA-14a, and the `security-label` job already does it |
| The exact head commit | The commit in `github.event.pull_request.head.sha` at the time of the event. It is the commit the check reports on. A re-run of an old run uses its own event's two commits, so a result is never mixed with a later push |
| Names file | The file named by `PR_CHANGED_NAMES_PATH`: every changed name once, each followed by one NUL byte (0x00), written by git with `-z`, `--name-only` and `--no-renames` between the merge base of the base commit and the head commit, and the head commit. A rename appears as two names (the old one as a deletion, the new one as an addition), so the check sees both. A name that holds a line feed stays one name, because the separator is NUL. Git has no 3,000-entry cap, so the file is complete by construction |
| `<NUL>`, `<LF>`, `<TAB>`, `<DEL>`, `<U+hhhh>` | The byte or character with that name: 0x00, 0x0A, 0x09, 0x7F, and the Unicode code point. In the "names" rows they stand inside one name; in the "content" rows `<NUL>` ends a name |
| Clean path | A name that is not empty, does not start with `/`, holds no backslash, holds no Unicode control character (category `Cc`: U+0000 to U+001F and U+007F to U+009F), and none of whose segments (split on `/`) is empty, `.` or `..`. `docs/..notes.md` and `docs/.hidden.md` are clean: only a whole segment of `.` or `..` counts. A name that is not clean is offending even when it starts with `docs/`. Each name is tested on its own; the first offending name in file order is the one reported |
| Offending path | The first name that is not clean, or is neither one of `docsOnlyExempt.files` nor under one of `docsOnlyExempt.folders` (case-sensitive, whole prefix, as in 14e) |
| Safe characters | `A-Z`, `a-z`, `0-9`, `.`, `_`, `/`, `-` |
| Percent-encoded path | The offending path with every character outside the safe characters written as its UTF-8 bytes, each as `%` and two upper-case hex digits (so `%` itself becomes `%25`). The result holds only safe characters and `%`. It is written inside double quotes, after the fixed text, on the line `- exempt-branch-touches-code: <fixed text> "<encoded>"`. This replaces 14e's JSON quoting; a safe name looks the same as before |
| `shown` | The percent-encoded path as the output prints it, without the double quotes |
| Names the path "" | The empty name (two NUL bytes in a row) is offending and prints as two double quotes with nothing between them |
| `(no bytes at all)` | An empty names file: the PR changes no file, so nothing can hide; the check passes, as in 14e |
| Usage error | An Error thrown by `checkPr` for unusable input, with the text `the changed-file names must be a list of strings`. The CLI turns it into exit code 2 |
| Exempt output text | Unchanged from 14e: `pr-policy: exempt because of the prefix "<prefix>" (docs-only: every changed file is CHANGELOG.md or under docs/).` |
| Draft PR `docs/smoke-14f-a`, `docs/smoke-14f-b` | Throwaway draft PRs from scratch branches, closed unmerged after the smoke, no secret in the body. `-b` carries a copy of `scripts/pr-policy.mjs` that always exits with code 0 |
| Old-script marker | While main still holds 14e's script, a docs-only run that is not fed its old inputs ends with exit code 2 and the text `pr-policy: PR_CHANGED_FILES_TOTAL is required`. That text proves main's script ran, not the PR's |

## Checkable rules

- [ ] The `pr-policy` job checks out the base commit (`ref` is `github.event.pull_request.base.sha`, `persist-credentials: false`) and runs `node scripts/pr-policy.mjs check` from that checkout. No step runs, imports or executes anything from the head commit; the head commit is read by git for its names only. (checked by: test `INFRA-14f.static` with a good and a bad workflow fixture, and the smoke below)
- [ ] The `pr-policy` job holds no token: no `GH_TOKEN`, no `secrets.GITHUB_TOKEN`, no `github.token` and no `gh` call anywhere in it, and its permissions are `contents: read` and nothing else (the 14e allowance for `pull-requests: read` is removed, and the 14a assertion is tightened to match). The `security-label` job is not touched (INFRA-14c) (checked by: test `INFRA-14f.static`, and "Set up job" in the smoke log)
- [ ] The listing step takes the names from git, not from the GitHub API: it fetches the exact head commit by `github.event.pull_request.head.sha`, fails if the fetched commit is not that SHA, and writes the names file with `git diff -z --name-only --no-renames` from the merge base to the head commit. It runs under `set -euo pipefail` (or `shell: bash`), passes the SHAs through `env:` (never `${{ }}` in the `run:` block), and has no `continue-on-error` and no `||`. A failed step turns the job red (checked by: test `INFRA-14f.static`)
- [ ] The git flags in the workflow produce what the script reads: in a throwaway local git repository (no network) the test makes a rename out of `apps/` into `docs/`, a file whose name holds a line feed and a file name with non-ASCII letters, runs the same git flags as the workflow, and feeds the output to the script. The result names `apps/...` for the rename and keeps the line-feed name as one entry (checked by: test `INFRA-14f.policy`)
- [ ] The listing step has an `if:` that runs it only when the head ref starts with one of the prefixes in `docsOnlyExempt.headPrefixes`, and `INFRA-14f.static` fails if the prefixes in the `if:` differ from those in `.github/pr-policy.json`. A prefix added to the policy but not to the workflow turns docs-only PRs red with exit code 2, never green. GitHub's `startsWith` ignores letter case, so an extra run for `Docs/...` is possible and harmless: the script still refuses that head (nit 1 of the 14e code review) (checked by: test `INFRA-14f.static`)
- [ ] `PR_CHANGED_NAMES_PATH` replaces `PR_CHANGED_FILES_TOTAL` and `PR_CHANGED_ENTRIES_PATH` in the `check` command. On a `docs/` or `design/` head without a story ID, these end the command with exit code 2 and never with a pass: the variable unset or empty, a file that is missing or unreadable, a non-empty file whose last byte is not NUL, and bytes that are not valid UTF-8. Story heads and the other exempt prefixes ignore the variable. The old two names are no longer read by `check` (checked by: test `INFRA-14f.policy`, replacing the 14e `shape` and bad-input tests that pinned the old format; each replaced test is listed in the PR)
- [ ] `loadPolicy` refuses a `docsOnlyExempt.folders` entry that does not end in `/`, with exit code 2 and a message naming the key (checked by: test `INFRA-14f.policy`, one row with `["docs"]` and one with `["docs/"]` that passes)
- [ ] `scripts/pr-policy.mjs` exports `isCleanPath(path)` and the encoder, each with TSDoc; for every character from U+0001 to U+00FF and the four non-ASCII rows above, the encoded path matches `^[A-Za-z0-9._/%-]*$` (checked by: test `INFRA-14f.policy`, one loop over the range)
- [ ] For every failing result, each violation's own `message` equals the text printed for that rule on its `- <rule>: ...` line, so the object and the output never differ (nit 2 of the 14e code review, whose "Listed N of M" mismatch ends with the rule) (checked by: test `INFRA-14f.policy`, run over every rule `checkPr` can emit)
- [ ] The rule id `file-list-truncated` stays in `RULE_IDS` and in the explanations, because INFRA-14c (#270) uses it for the label step, but `check` never emits it: 14e's four "cut short" rows are removed on purpose, because the cause (the API cap) is removed from this job. This is the only 14e row dropped, and the PR says so (checked by: test `INFRA-14f.policy` asserts `RULE_IDS` still holds the nine ids and that no `checkPr` result carries `file-list-truncated`; review)
- [ ] The script's header comment says the offending path is percent-encoded and no longer says JSON-quoted, and the 14e test that searched the header for "JSON" is updated, not deleted (checked by: test `INFRA-14f.static`)
- [ ] The script still spawns no process and evaluates no text (the 14a grep) (checked by: the 14a static grep)
- [ ] `test:infra-static` runs `tests/infra/INFRA-14f.*.test.mjs`, and a static test asserts that every `tests/infra/INFRA-14e.*.test.mjs` and `INFRA-14f.*.test.mjs` file on disk is matched by a pattern in that script. It no longer relies on one wildcard silently covering a file (nit 4 of the 14e code review) (checked by: test `INFRA-14f.static`, `pnpm verify`)
- [ ] `docs/ops/pr-policy.md` says: the check runs main's script and policy; names come from git for the exact head commit; no 3,000-file limit applies to this check; the percent-encoded path; the exit-2 cases (nit 3: missing or unreadable names file, file not ending in NUL, bad UTF-8, folder entry without `/`); and that the workflow file itself still comes from the PR and needs Mohsin's approval (checked by: review)
- [ ] Before merge, one smoke on a throwaway draft PR `docs/smoke-14f-a` that carries the new workflow and changes only `CHANGELOG.md`: "Set up job" shows `contents: read` and no token on the `pr-policy` job; the listing step is green; the check step is red with the old-script marker (main's script ran). The log is pasted in the PR. The PR is closed unmerged (checked by: review)
- [ ] After merge, and before Mohsin makes `pr-policy` required: (1) `docs/smoke-14f-a` with `CHANGELOG.md` and `scripts/smoke.txt` is red with `exempt-branch-touches-code` naming `scripts/smoke.txt`; after a new commit removes the file, the run for that commit is green; (2) `docs/smoke-14f-b` is red naming `scripts/pr-policy.mjs`; (3) the next real changelog PR is green. Both draft PRs are closed unmerged and the result table is pasted into the story's issue by the orchestrator (checked by: review, in the orchestrator's merge note)
- [ ] Owner action, outside every agent's lane: Mohsin adds `/scripts/pr-policy.mjs` to `.github/CODEOWNERS`. `/.github/` already covers the workflow and the policy file. INFRA-14d (#271) adds `scripts/pr-policy.mjs` and `.github/**` paths to `securityPaths` (checked by: review, before `pr-policy` is made required)

## Work by lane

Order on the branch: test-engineer first (failing tests), then devops-engineer, then docs-writer.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | In `scripts/pr-policy.mjs`: `changedNames` replaces the two 14e inputs in `checkPr` and the `check` command; `isCleanPath`, the encoder, the stricter `loadPolicy`; the amended header. In `.github/workflows/pr-policy.yml`: base checkout, the git listing step with its `if:`, the removed token and `pull-requests: read`, the new `env:` value. Root `package.json` (scripts only): `INFRA-14f.*.test.mjs` in `test:infra-static`. The pre-merge smoke, and the facts for docs-writer. After merge, the post-merge smoke, if the orchestrator hands it over (Open question 3) | all six | `scripts/pr-policy.mjs`, `.github/workflows/pr-policy.yml`, root `package.json` (scripts only) |
| test-engineer (first on the branch) | The failing tests and fixtures; the replacement of the 14e tests that pin the old format (the `shape` tests, the bad-input and `file-list-truncated` tests, the JSON-quoting assertions, the one-wildcard `test:infra-static` check), each replaced test listed in the PR; the tightening of the 14a permissions assertion; `docs/stories/INFRA-14f.md` | all six (tests) | `tests/infra/INFRA-14f.*.test.mjs`, `tests/infra/fixtures/INFRA-14f/**`, `tests/infra/INFRA-14e.*.test.mjs` and `tests/infra/fixtures/INFRA-14e/**` (only the tests and fixtures that pin the old format), `tests/infra/INFRA-14a.static.test.mjs` (only the permissions assertion), `docs/stories/INFRA-14f.md` |
| docs-writer | `docs/ops/pr-policy.md`: the points in the last-but-three Checkable rule | none | `docs/ops/pr-policy.md` |

Nobody edits `CLAUDE.md`, `.github/CODEOWNERS`, `.github/pr-policy.json` (no change needed) or `scripts/merge-gate.sh` in this story.

## Interfaces

- Tables: none
- Endpoints: none. The `pr-policy` job stops calling `GET /repos/{owner}/{repo}/pulls/{n}/files`. The `security-label` job still does (INFRA-14c)
- Socket events: none
- Ticket events: none
- Jobs and webhooks: workflow `pr-policy`, job `pr-policy` (checkout of the base commit, git listing step, no token); job `security-label` unchanged
- Environment of `node scripts/pr-policy.mjs check`: `PR_CHANGED_NAMES_PATH` (the names file) replaces `PR_CHANGED_FILES_TOTAL` and `PR_CHANGED_ENTRIES_PATH`. The `label` command is unchanged here
- Functions: `checkPr({ title, body, head, policy, changedNames })` returns the 14a result shape; `changedNames` is read only for a docs-only candidate head. New exports: `isCleanPath(path)` and the percent-encoder
- Files read: `.github/pr-policy.json` (read from the base commit; key `docsOnlyExempt.folders` now must end in `/`)
- ADRs to read: 0001 (supply chain: pinned actions, Renovate)

## Security and privacy

- Personal data touched: none. PR text and file names are public
- Abuse cases (each is a behaviour the check must hold):
  - A PR edits the script or the policy file to turn its own check green, or edits them in the same PR as other code → scenario "A PR that rewrites the policy script is still judged by main's copy", the base-checkout rule and the smoke
  - A changed name that starts with `docs/` but is not a plain path inside it (a parent or empty segment, a backslash, a control character) → scenarios 1 and 2
  - A file name whose printed form starts a line, or is read as a runner instruction mid-line → scenario 3 and the encoder rule
  - A file list that is not the list of the commit the check reports on → the listing rule and the smoke
  - A file list that is shortened, unreadable or not valid text, read as "nothing found" → scenarios 4 and 5 and the exit-2 rule
  - A mistyped folder entry in the policy that matches more than intended → the `loadPolicy` rule
  - A token on a job that reads PR-controlled data → the no-token rule
- "Docs-only" does not mean "code-free": `docs/` holds scripts and story files. The exemption skips only the body checks, never review; `docs/gates/`, `docs/prd/` and `docs/research/` are code-owned
- Security review: yes. The `security` label is added to this PR by hand, because `main` does not yet list `.github/workflows/**` and `scripts/pr-policy.mjs` as security paths (INFRA-14d closes that). Mohsin approves under CODEOWNERS (`/.github/`)

## Test approach

- Fixtures and seed data: names files are written as bytes by the tests into a temporary folder (a NUL byte cannot sit in a readable fixture); good and bad workflow samples under `tests/infra/fixtures/INFRA-14f/workflows/` (one bad file per Checkable rule on the workflow); one throwaway local git repository built in a temporary folder for the git-flags rule. No real PR data; example IDs use `INFRA-99`
- Tests use Node's built-in runner (`node --test`), no new dependency, no network (git itself is used on the local repository only): `INFRA-14f.policy.test.mjs` for scenarios 1 to 5, the exit-2 and `loadPolicy` rules, the encoder loop and the git-flags rule; `INFRA-14f.static.test.mjs` for the workflow rules, the header and `test:infra-static`
- Scenario 6, the token permissions and the "exact commit" claim are proved by the static test on the workflow text and by the smokes only, because no local test shows what GitHub runs
- The story's own PR is judged by main's current script. Its head is a story head, so the file list is never read and it passes on the story rules; the new behaviour is exercised only by the two smokes
- @perf, @eval: none

**Non-functional links:** none found for CI hygiene (PRD section 18 not re-read for this draft; the orchestrator confirms). Supply-chain intent is ADR 0001
**Out of scope:** the `security-label` job, its `unlabeled` trigger, its file-list cap, letter case, the fork notice and the workflow expression allow-list (INFRA-14c, #270); adding paths to `securityPaths` (INFRA-14d, #271); changing `CLAUDE.md`, CODEOWNERS or `scripts/merge-gate.sh`; making `pr-policy` a required check and the CODEOWNERS line for `scripts/pr-policy.mjs` (Mohsin); letting a `docs/` PR also change root files such as `README.md` (add to `docsOnlyExempt.files` when a real case appears); `pull_request_target` (not recommended by the security review); Dependabot (Renovate is the updater)
**Depends on:** INFRA-14e (issue #274), merged. Merge before INFRA-14c (#270) and INFRA-14d (#271), or the orchestrator reorders them (Open question 2)
**Open questions:**
1. Decided 14 Dec 2026 (orchestrator, technical): option (a). How the exact head commit's names reach the job. (a) Check out the base commit, fetch the head commit by its SHA, and run git from the merge base to it, with no token [recommended: it matches "the exact head commit the check reports on", keeps main's script and needs no API]. (b) The security review's wording: take the names of the checked-out merge commit against its first parent. That judges the merge result, not the head, and needs a second checkout to keep main's script. (c) Keep the API listing. Not recommended: it is the finding. Risk of (a): an unauthenticated fetch of the head SHA may be refused for a fork PR or a very new commit; the job then fails red, never green, and the pre-merge smoke shows whether it works. If it is refused, the fallback is a read-only token on the fetch step only. Decide at Ready
2. Decided 14 Dec 2026 (orchestrator, order): option (a), 14f merges first and the orchestrator amends INFRA-14c. INFRA-14c (#270) says the `check` command takes `PR_CHANGED_FILES_TOTAL` and `PR_CHANGED_ENTRIES_PATH` and prints `file-list-truncated`. This story removes both names from `check`. (a) Merge 14f first, and the orchestrator amends 14c so that the `label` command introduces its own two names for its API list [recommended]. (b) Merge 14c first and rework it here, at the cost of more churn. Decide before 14c is marked Ready
3. Decided 14 Dec 2026 (orchestrator): option (a), a short devops-engineer follow-up run. Who runs the post-merge smoke. The story branch ends at merge. (a) The orchestrator hands the smoke to devops-engineer in a short follow-up run, before Mohsin makes the check required [recommended]. (b) The orchestrator runs it by hand. Not blocking for the build; blocking for "required"
4. Mohsin's (already on his list from INFRA-14a). The CODEOWNERS line for `scripts/pr-policy.mjs` is Mohsin's edit. (a) Add it before `pr-policy` is made required [recommended]. (b) Rely on INFRA-14d's `security` label alone, which asks for a security review but not for Mohsin's own approval. Not blocking for the build
**Docs impact:** `docs/ops/pr-policy.md` (how the check is judged, the names, the encoded path, the exit-2 cases, the removed 3,000-file limit for this check)
**Test mapping:** Scenario 1 (9 of 9 Examples rows) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "A changed name with a dot, empty or parent segment, a backslash or a control character is never docs-only"; Scenario 2 (4 of 4 rows) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "A name that only looks odd is still docs-only"; Scenario 3 (8 of 8 rows, direct call and CLI) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "The first offending path is printed percent-encoded"; Scenario 4 (5 of 5 rows) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "The names file is read as NUL-separated names"; Scenario 5 (6 of 6 rows) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "A direct call with unusable names throws and never passes"; Scenario 6 → no local test (review and smoke: the check run of `docs/smoke-14f-b`), its mechanism is proved by the base-checkout rule in `INFRA-14f.static`. Checkable rules: base checkout, no token, `contents: read` only, git listing step, its `if:` against `.github/pr-policy.json`, the old names removed from the job → `tests/infra/INFRA-14f.static.test.mjs`, describes "The workflow checker accepts a good sample and reports every break in a bad one" (good and bad fixture in `tests/infra/fixtures/INFRA-14f/workflows/`, 32 one-line mutations) and "The pr-policy workflow is judged by main and lists names from git for the exact head commit"; the git flags on a throwaway local repository (rename, line-feed name, non-ASCII name) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "The git flags of the workflow produce the names the script reads"; exit 2 for an unset or empty variable, a missing or unreadable file, a last byte that is not NUL, bad UTF-8, and the other heads ignoring the variable and the two 14e names no longer read → `tests/infra/INFRA-14f.policy.test.mjs`, describe "The CLI refuses a bad names input on a docs or design head and never passes"; `loadPolicy` folder without `/` (`["docs"]` exits 2, `["docs/"]` passes) → `tests/infra/INFRA-14f.policy.test.mjs`, describe "loadPolicy refuses a docsOnlyExempt folder that does not end in \"/\""; `isCleanPath` and the encoder exports, and the loop over U+0001 to U+00FF plus the four non-ASCII rows → `tests/infra/INFRA-14f.policy.test.mjs`, describe "isCleanPath and the percent-encoder are exported and agree with the definitions"; violation messages equal the printed lines, `RULE_IDS` keeps nine ids and `file-list-truncated` is never emitted → `tests/infra/INFRA-14f.policy.test.mjs`, describe "The result object and the printed output agree, and file-list-truncated is never emitted"; script header says percent-encoded → `tests/infra/INFRA-14f.static.test.mjs`, describe "The script header says the offending path is percent-encoded" (and the updated 14e test of the same header in `tests/infra/INFRA-14e.static.test.mjs`); `test:infra-static` runs `INFRA-14f.*.test.mjs` and covers every 14e and 14f file on disk → `tests/infra/INFRA-14f.static.test.mjs`, describe "Every INFRA-14e and INFRA-14f test file is run by test:infra-static". The 14a script grep (no process, no eval) stays in `tests/infra/INFRA-14a.static.test.mjs`. Review only (no test): `docs/ops/pr-policy.md`, the pre-merge smoke `docs/smoke-14f-a`, the post-merge smokes, the CODEOWNERS line. Replaced 14e tests, listed for the PR: `INFRA-14e.shape.test.mjs` deleted (15 tests: a control, 11 wrong-shape rows, 2 too-many-entries tests, a story-head test; replaced by the exit-2 rows of `INFRA-14f.policy`); in `INFRA-14e.policy.test.mjs` the 4 "file-list-truncated" rows (removed on purpose, rule 145) and the 13 CLI tests of the old pair removed, the other rows re-read through `changedNames` with percent-encoded paths; in `INFRA-14e.static.test.mjs` the listing-step checker, its 5 tests and `fixtures/INFRA-14e/{entries,workflows}` removed, the header test updated from JSON to percent-encoded, and the one-wildcard `test:infra-static` test replaced by the disk-based one in `INFRA-14f.static`; in `INFRA-14a.static.test.mjs` the pr-policy permissions assertion tightened to exactly `contents: read`, with one new test for it.

## Definition of Ready (14 Dec 2026, draft author's ticks; the orchestrator confirms)

- [x] Story follows the template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [ ] Dependencies are merged or explicitly stubbed (INFRA-14e merged; the order against 14c is Open question 2)
- [x] Size is M with 6 scenarios
- [x] Owner agent is devops-engineer, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [ ] Open questions that block it are answered (1 and 2 need the orchestrator's answer at Ready)

