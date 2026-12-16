Issue: created by queue step 121 (number added when it runs)

# INFRA-21 Repair a new agent worktree's packages before work starts

Status: Ready-checked by the orchestrator on 16 Dec 2026 (drafted by devops-engineer; decision D45: "a small setup story now, and Mohsin reports the copy fault to Anthropic; the script goes once the copy is fixed")
Epic: INFRA Infrastructure · Phase: P0 · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler
PRD refs: `CLAUDE.md` rule 3 ("green before review": `pnpm verify` must pass locally, and `pnpm lint` cannot in a worktree today) and rule 9 (no new dependency); `docs/adr/0001-tech-stack.md` (pnpm 12, ESLint 10, Oxlint, TypeScript 7 with the TypeScript 6 compiler kept for ESLint)
Owner agent: devops-engineer
Lanes: devops-engineer (owner), test-engineer (tests), docs-writer (ops note)
Security review: no. `scripts/**` is not a rule 5 path, and the script touches no personal data, upload, webhook, auth or security header. What it does carry is a write-boundary risk (it must never write outside its own worktree); scenarios 4 to 6 prove that, and the code-reviewer should read them with extra care

## Story

As Mohsin, I want a new agent worktree's installed packages repaired with one command before the agent starts work, so that `pnpm lint` and `pnpm verify` give the same answer in a worktree as they do in CI, and no agent has to rebuild links by hand or lose time on a lint failure that is not its own.

## Context

Claude Code copies `node_modules` into each sub-agent worktree, using the list in `.worktreeinclude`. The copy keeps only 172 of the 628 relative symlinks under `node_modules/.pnpm/*/node_modules/`. One missing link is `node_modules/.pnpm/typescript-eslint@8.74.0_@typescript+typescript6@6.0.2_eslint@10.16.0/node_modules/typescript`, which should point to `../../@typescript+typescript6@6.0.2/node_modules/@typescript/typescript6`. Without it ESLint loads TypeScript 7.0.2 instead of the TypeScript 6 compiler it needs, and `pnpm lint` exits 2 in every worktree, while CI (a fresh install) is green. Separately, the copied `node_modules/.pnpm-workspace-state-v1.json` records the main checkout's absolute paths, so pnpm's default-on `verifyDepsBeforeRun` starts an install in the worktree; that install runs the `prepare` script (`lefthook install`), which fails because `.git/hooks` is write-protected (on purpose).

The repair was proven on 16 Dec 2026: re-create each missing link with the same relative target the main checkout has (reading main's `node_modules`, never writing to it), then run `pnpm install --frozen-lockfile --ignore-scripts --offline` in the worktree, which rewrites the state file in about 76 ms. After that `pnpm lint` exits 0 and no automatic install starts. This story turns that repair into a script with tests. It is a stop-gap: Mohsin is reporting the copy fault to Anthropic, and the script and its tests are deleted once Claude Code copies the links correctly (decision D45).

## Acceptance criteria

```gherkin
@INFRA-21 @unit
Scenario: Missing links are re-created with the main checkout's relative targets
  Given a main checkout whose package folders hold a plain link and a scoped link, each with a relative target
  And an agent worktree with the same package folders but without those two links
  When the bootstrap script runs in the worktree
  Then the worktree holds both links, each with exactly the target text the main checkout has
  And both links lead to folders that exist in the worktree

@INFRA-21 @unit
Scenario: A worktree that already holds every link is left unchanged
  Given an agent worktree that already holds every link the main checkout has
  When the bootstrap script runs in the worktree
  Then no link in the worktree is replaced or changed
  And the summary line reports 0 links created

@INFRA-21 @unit
Scenario: A link whose target is absent in the main checkout is reported, not invented
  Given a main checkout with a link whose target folder does not exist in the main checkout
  And an agent worktree without that link
  When the bootstrap script runs in the worktree
  Then no link is created at that place in the worktree
  And the output names the link with the reason "main-target-missing"
  And the script exits with code 1

@INFRA-21 @unit @security
Scenario: The script refuses to run in the main checkout
  Given the working folder is the main checkout itself
  When the bootstrap script runs there
  Then the script prints "worktree-bootstrap: refusing to run in the main checkout" and the folder's path
  And the script exits with code 2
  And no pnpm command is started and no file in the main checkout changes

@INFRA-21 @unit @security
Scenario: Nothing is written outside the worktree
  Given a main checkout whose files and folders are not writable
  And a neighbouring folder with known contents
  When the bootstrap script repairs a worktree
  Then every file, folder and link in the main checkout and in the neighbouring folder is byte for byte as before
  And every link the script created is inside the worktree's "node_modules/.pnpm" folder

@INFRA-21 @unit @security
Scenario: A package folder that leads out of the worktree is not written through
  Given an agent worktree whose package folder "node_modules" is a link to a folder in the main checkout
  When the bootstrap script runs in the worktree
  Then nothing is written inside that linked folder
  And the output names the package folder with the reason "outside-worktree"
  And the script exits with code 1

@INFRA-21 @unit
Scenario: One offline install in the worktree follows the repair, so pnpm starts no install of its own
  Given an agent worktree whose links are missing
  And a stand-in "pnpm" that records its arguments, its working folder and whether the links existed when it started
  When the bootstrap script runs in the worktree
  Then the stand-in is started exactly once, with the arguments "install --frozen-lockfile --ignore-scripts --offline"
  And its working folder is the worktree's root, after the missing links were created

@INFRA-21 @unit
Scenario Outline: The summary line and the exit code report what happened
  Given a main checkout with 5 links, and an agent worktree prepared as "<situation>"
  When the bootstrap script runs in the worktree
  Then the last line of output is "<summary>"
  And the script exits with code <exit>
  And every link created before an install failure is still in place

  Examples:
    | situation                                          | summary                                                              | exit |
    | all 5 links present                                | worktree-bootstrap: created=0 present=5 unresolved=0 install=ok      | 0    |
    | 2 links missing, both resolvable                   | worktree-bootstrap: created=2 present=3 unresolved=0 install=ok      | 0    |
    | 2 links missing, 1 target absent in main           | worktree-bootstrap: created=1 present=3 unresolved=1 install=ok      | 1    |
    | 2 links missing, the stand-in pnpm exits with 1    | worktree-bootstrap: created=2 present=3 unresolved=0 install=failed  | 3    |
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Bootstrap script | `scripts/worktree-bootstrap.mjs`, run as `node scripts/worktree-bootstrap.mjs [--worktree <dir>] [--main <dir>]` from inside an agent worktree |
| Worktree | `--worktree <dir>` when given, otherwise the top folder of the git checkout the script is run in (`git rev-parse --show-toplevel`) |
| Main checkout | `--main <dir>` when given, otherwise the folder that holds the shared `.git` (`git rev-parse --path-format=absolute --git-common-dir`, one level up) |
| "The main checkout itself" | The worktree and the main checkout have the same real path (after resolving links) |
| Package folder | A folder `node_modules/.pnpm/<package>/node_modules`, in either checkout. `<package>` is the virtual-store name, for example `typescript-eslint@8.74.0_@typescript+typescript6@6.0.2_eslint@10.16.0` |
| Link | A symbolic link directly inside a package folder (`typescript`), or directly inside a scope folder of a package folder (`@types/node`; a scope folder is a real folder whose name starts with `@`). Only links in the main checkout's package folders are read |
| "Relative target" | The link's target text exactly as the main checkout stores it (for example `../../@typescript+typescript6@6.0.2/node_modules/@typescript/typescript6`), copied verbatim; never made absolute |
| Present | Anything exists at the link's place in the worktree (a link, a file or a folder; `lstat` succeeds). Present entries are never replaced, deleted or compared |
| Created | The place was empty in the worktree and the script made the link there |
| Unresolved | A link the script did not create and that is not present. Reasons, printed as `unresolved: <path> (<reason>)`: `main-target-missing` (the link's target does not exist in the main checkout), `worktree-folder-missing` (the worktree has no such package folder or scope folder, or the folder the link's target names does not exist in the worktree, so the script would have to invent one or leave a dangling link), `outside-worktree` (the package folder's or scope folder's real path is not inside the worktree's real path, or the link's target, resolved from where the link would sit, is not inside the worktree's real path) |
| Install command | `pnpm install --frozen-lockfile --ignore-scripts --offline`, run once with the worktree root as working folder, after all links are created. `--frozen-lockfile`: `pnpm-lock.yaml` cannot change. `--ignore-scripts`: `prepare` (`lefthook install`) is not run, because `.git/hooks` is write-protected on purpose. `--offline`: nothing is fetched, because the pnpm store is read-only and the sandbox has no need of the network |
| Summary line | The last line on standard output: `worktree-bootstrap: created=<n> present=<n> unresolved=<n> install=<ok\|failed>`. Every link the main checkout has is counted once, in exactly one of created, present or unresolved |
| Exit codes | `0` finished and nothing unresolved. `1` finished with at least one unresolved link and the install ok. `2` refused or could not start: run in the main checkout, no `node_modules/.pnpm` in the main checkout, a bad option, or an unexpected file-system error that stops the run (printed on standard error; no install is started after it). `3` the install command failed (takes precedence over 1; links already created stay). Precedence: 2, then 3, then 1, then 0 |
| Refusal message | `worktree-bootstrap: refusing to run in the main checkout (<real path>); run it inside an agent worktree`, on standard error |
| "Not writable" (scenario 5) | The test removes write permission from every file and folder it built for the main checkout and the neighbouring folder, so any write attempt fails loudly; the test restores permission in its clean-up |
| Stand-in `pnpm` | An executable named `pnpm` in a temporary folder placed first on `PATH` by the test. It appends its arguments, its working folder and `links-present=<yes\|no>` to a log file and exits with the code the test sets (default 0) |

## Checkable rules

- [ ] The script uses only Node built-in modules; `package.json` gains no dependency (checked by: test `INFRA-21.static.test.mjs` reads the script's imports and the root `package.json`)
- [ ] The script only ever creates links: its source never calls `rmSync`, `unlinkSync`, `renameSync`, `writeFileSync` or `cpSync` (so it cannot delete, replace or copy anything), `symlinkSync` is the only write it makes itself, and it has no `--force` option (checked by: test `INFRA-21.static.test.mjs`, searching the source for those five names and for "force")
- [ ] The script starts with a header comment that says what it is for, names INFRA-21 and decision D45, and says it is to be deleted once Claude Code copies links correctly (checked by: test `INFRA-21.static.test.mjs`)
- [ ] The root `test:infra-static` script runs `tests/infra/INFRA-21.*.test.mjs`, so `pnpm verify` runs these tests (checked by: test `INFRA-21.static.test.mjs`)
- [ ] The tests never touch the real main checkout, the real pnpm store or the network: every checkout is built in a temporary folder (checked by: review of the test files)
- [ ] A smoke on a real agent worktree is pasted in the PR: before the script, `pnpm lint` exits 2; after it, `pnpm lint` exits 0, `pnpm run --silent check:boundaries` starts no install, and `git status` shows no change to `pnpm-lock.yaml` (checked by: review of the pasted output; this is the only place the real pnpm 12.27.0 and the real state file are exercised)
- [ ] No file under `.claude/**`, no `.worktreeinclude` and no `scripts/merge-gate.sh` is in the PR's file list (checked by: review of `git diff --name-only`)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | `scripts/worktree-bootstrap.mjs` (reason for `.mjs`: below); the `tests/infra/INFRA-21.*.test.mjs` entry in the root `test:infra-static` script, as INFRA-14e and INFRA-16 did; the smoke on a real agent worktree pasted in the PR; facts for docs-writer | all eight | `scripts/worktree-bootstrap.mjs`, root `package.json` (the `test:infra-static` script only), `docs/stories/INFRA-21.md` (this row only) |
| test-engineer | Failing tests first, in the style of the neighbouring `tests/infra/*.test.mjs`: `INFRA-21.bootstrap.test.mjs` (the eight scenarios; builds a main checkout, a worktree, a neighbouring folder and a stand-in `pnpm` in a temporary folder; one test uses a real `git init` and `git worktree add` in that temporary folder to prove the default folder detection and the refusal there) and `INFRA-21.static.test.mjs` (the four static rules); the story file committed on the branch | all eight (tests) | `tests/infra/INFRA-21.*.test.mjs`, `tests/infra/lib/infra-21.mjs` (a shared fixture builder, only if both test files need it), `docs/stories/INFRA-21.md` |
| docs-writer | `docs/ops/worktree-bootstrap.md` from the devops-engineer's facts (when to run the script, the exit codes, that it is a stop-gap to delete), at close-out with the changelog entry | none (documentation) | `docs/ops/worktree-bootstrap.md`, `CHANGELOG.md` |

Why `.mjs` and not a shell script: the job is reading link targets exactly, comparing real paths to decide "inside the worktree", and never following a link out of it. Node does that the same way on macOS and Linux, while a shell script would need `readlink` and `find` options that differ between BSD (the Mac mini) and GNU (CI). Every other infra test and tool in `scripts/` already runs on Node, and the tests start the script the same way, so no new tool is introduced.

## Interfaces

- Files: new `scripts/worktree-bootstrap.mjs`; new `tests/infra/INFRA-21.*.test.mjs`; root `package.json` (`test:infra-static` only); new `docs/ops/worktree-bootstrap.md` (docs-writer, from the devops-engineer's facts)
- Reads (never writes): the main checkout's `node_modules/.pnpm/*/node_modules/**`
- Writes: links under the worktree's `node_modules/.pnpm/*/node_modules/**`, and whatever `pnpm install --frozen-lockfile --ignore-scripts --offline` writes inside the worktree (the state file `node_modules/.pnpm-workspace-state-v1.json` and `node_modules/.modules.yaml`)
- Starts: `pnpm` (from `PATH`), once; `git rev-parse` twice, read-only
- Tables, endpoints, socket events, ticket events, jobs and webhooks: none
- ADRs to read: 0001 (pnpm, ESLint and TypeScript versions)

## Security and privacy

Not required (Security review: no).

## Test approach

- Fixtures and seed data: no product data. Each test builds, in a temporary folder from `os.tmpdir()`, a small main checkout (a `node_modules/.pnpm/<package>/node_modules` tree with one plain link and one scoped link, relative targets, and the target folders), a worktree copy of it without the links, a neighbouring folder with a known file, and a stand-in `pnpm`. Package names are invented (`example-lib@1.0.0`); no real repository path is read or written. Targets use the same shape as the real one (`../../<package>/node_modules/<name>`, with an `@scope/` case).
- Scenario 5 hashes the whole main checkout and the neighbouring folder (paths, file bytes, link targets) before and after, and also removes write permission from them, so a stray write fails twice.
- Scenario 6 builds the worktree's package folder as a link to a folder in the temporary main checkout.
- Scenario 4 runs the script with the main checkout as `--worktree`, and again inside a real `git init` repository (no linked worktree) to prove the git-based detection.
- Scenario 7's stand-in `pnpm` cannot prove that real pnpm stops its own install. That proof is the pasted smoke (Checkable rule 6): the script's job is to run the one command that was shown to rewrite the state file.
- The tests use Node's built-in runner (`node --test`), no network, no Docker, no new dependency. They must fail before the script exists.
- @perf: none. @eval: none. @ci: none (no GitHub-only behaviour; the tests run in the existing `verify` job through `test:infra-static`).

**Non-functional links:** none after checking PRD section 18 (this is developer tooling; it touches no runtime, backup, header or observability requirement).
**Out of scope:** changing `.worktreeinclude`; any change under `.claude/**` (including wiring the script into an agent file, a hook or the worktree set-up, which is a later change by Mohsin); making the script run by itself; turbo cache behaviour and `.turbo`; the pnpm version; repairing anything other than the links in `node_modules/.pnpm/*/node_modules/**`; replacing or deleting a link or folder that is already present in the worktree; creating any missing folder, including a whole `@scope` folder the copy dropped (decision D46, 16 Dec 2026: the script stays link-only, and exit 1 with only `worktree-folder-missing` reasons is the normal result in a real worktree); running in or writing to the main checkout; fixing the copy fault itself (Mohsin reports it to Anthropic).
**Depends on:** none (the fault and the repair are proven on the current `main`).
**Open questions:** (1) non-blocking: the diagnosis counts missing links only under `node_modules/.pnpm/*/node_modules/`. Whether the links in the worktree's root `node_modules`, `apps/*/node_modules` and `packages/*/node_modules` are complete was not part of it; the install step recreates workspace links, and the pasted smoke will show it. If the smoke shows more missing links, the scope widens and the orchestrator decides. (2) non-blocking: the test-engineer's brief for this draft listed the `test:infra-static` entry under the test-engineer; this draft puts it with the devops-engineer, because "root `package.json` scripts" is the devops lane and INFRA-14e and INFRA-16 did the same. The orchestrator can swap it at ready check. (3) non-blocking: the issue number.
**Docs impact:** `docs/ops/worktree-bootstrap.md` (new, written by docs-writer from the devops-engineer's facts): when to run the script, the exit codes, and the note that it is a stop-gap to delete.
**Test mapping:** all in `tests/infra/INFRA-21.bootstrap.test.mjs`, one test per scenario, named `@INFRA-21 <scenario title>`: 1 "Missing links are re-created with the main checkout's relative targets"; 2 "A worktree that already holds every link is left unchanged"; 3 "A link whose target is absent in the main checkout is reported, not invented"; 4 "The script refuses to run in the main checkout" (also holds the real `git init` and `git worktree add` run for the default folder detection); 5 "Nothing is written outside the worktree"; 6 "A package folder that leads out of the worktree is not written through"; 7 "One offline install in the worktree follows the repair, so pnpm starts no install of its own"; 8 "The summary line and the exit code report what happened", four tests named `@INFRA-21 The summary line and the exit code report what happened: <situation>`, one per Examples row (4 of 4). Checkable rules 1 to 4 → `tests/infra/INFRA-21.static.test.mjs`, one test per rule (built-in imports and no new dependency; only links are created; header; `test:infra-static` entry). Rules 5 to 7 are checked by review. Added after the first code review, same file, each named `@INFRA-21 rule: <what>`, filed under the scenario whose behaviour it bounds: under 8 (summary and exit code): "a failed install and an unresolved link give exit 3 and install=failed" (precedence 3 over 1), "a main checkout without node_modules/.pnpm exits 2 and starts nothing", "a bad option exits 2 and starts nothing" (5 cases: unknown option, `--force`, loose argument, `--worktree` and `--main` without a folder), "an unexpected file-system error stops the run with exit 2" (4 cases: a worktree package folder that cannot be read, one that cannot be written, a main package folder that cannot be read; exit 2, a message on standard error, no summary line, pnpm not started; and a later package folder that cannot be written after links were made: exit 2, "Links already made stay in place", "made so far: N" with N the links on disk, no summary line), and for the "Unresolved" reasons "a package folder the worktree lacks is reported worktree-folder-missing and not made", "a scope folder the worktree lacks is reported worktree-folder-missing and not made", "a link whose target folder is missing in the worktree is reported worktree-folder-missing and not made"; under 6 (outside the worktree): "a scope folder that is a link out of the worktree gets nothing written and is outside-worktree", "a link whose relative target lands outside the worktree is not created", "a link whose absolute target lies outside the worktree is not created" and "a main checkout laid out deeper than the worktree cannot make a link leave the worktree" (all three: `outside-worktree`, exit 1).

## Definition of Ready (orchestrator ticks before assigning)

- [x] Story follows this template, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (permission: refusal in the main checkout, no writes outside the worktree)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed (none)
- [x] Size is S, M or L; anything larger has been split (M: one script, eight scenarios, a fixture builder, a pasted smoke)
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked (none blocks)
