# PR policy check

The `pr-policy` check runs on every pull request to `main`. It reads the PR title and body and
compares them with the rules the merge gate uses, so a fault shows when the PR opens, not at merge.
It also adds the `security` label when a PR changes a security path.

## How the check is judged

The check uses main's rules, not the PR's. The job checks out the base commit, which is the tip of
`main` when the PR event fired, and runs `scripts/pr-policy.mjs` and `.github/pr-policy.json` from
that copy. A PR cannot change the script or the policy that judge it. A change to either file
applies to the PRs opened after it merges.

The job holds no token and has read access to the repository contents only. It does not call the
GitHub API. It reads the PR title, body and branch name through the workflow's environment values.

The file list comes from git, for the exact head commit. The job fetches the head commit by its
SHA and checks that the fetched commit is that SHA. It then lists the changed names between the
merge base and the head commit. If any step fails, the job fails. There is no fallback.

GitHub's 3,000-file limit does not apply to this check, because git lists the names. A PR of any
size is judged on every changed file.

A fork PR's head commit may be refused by the fetch. The job then turns red, never green.

## What it checks

- The body has a line starting `Closes #<issue>`, and that is the first closing keyword in the body.
- The body has the scenario table (a line containing `| Scenario`).
- The body contains no TODO or TBD.
- For a `story/`, `design/` or `adr/` branch, the title reads `<ID>: <title>`, with the ID from the branch name.
- The branch name is one of those kinds, or an exempt prefix (`prd/`, `meta/`, `plan/`, `renovate/`, `dependabot/`).
  These prefixes are exempt whatever the PR changes, and they need no file list.

### The docs-only exemption

A branch that starts with `docs/` or `design/`, and has no story ID in its name, is exempt only when
every changed file is `CHANGELOG.md` (the file at the root of the repository) or sits under `docs/`.
This lets changelog and documentation PRs pass without a closing line or a scenario table.

- Pass: a branch `docs/changelog-x` that changes `CHANGELOG.md` prints
  `pr-policy: exempt because of the prefix "docs/" (docs-only: every changed file is CHANGELOG.md or under docs/).`
- Fail: the same branch that also adds `scripts/a.mjs` fails with `exempt-branch-touches-code`, and the
  output names `scripts/a.mjs` as the first offending path.
- A renamed file counts twice. A move from `apps/web/guide.md` into `docs/` fails, because the old name is
  checked too.
- The match is case-sensitive. `Docs/notes.md`, `docs-old/notes.md` and `packages/db/CHANGELOG.md` are not docs-only.
- A path is not docs-only if it has an empty segment, a `.` or `..` segment, a backslash, or a control
  character. So `docs/../apps/web/page.tsx` and `docs//notes.md` fail. A name such as `docs/.hidden.md`
  or `docs/..notes.md` is fine, because only a whole `.` or `..` segment counts.
- A branch with a story ID, such as `design/ARCH-04b-…`, keeps the story rules and is not exempt. Story
  branches and the other exempt prefixes ignore the file list.

### How an offending path is printed

The first offending path is printed percent-encoded, so that a file name cannot hide a line break or
inject text into the output. Every character outside `A-Z`, `a-z`, `0-9`, `.`, `_`, `/` and `-` is
written as its UTF-8 bytes, each as `%` and two upper-case hex digits. A `%` becomes `%25`.

For example, `apps/é.ts` prints as `apps/%C3%A9.ts`, and `apps/a b.ts` prints as `apps/a%20b.ts`.
A safe name prints as it is. The output shows the encoded path in double quotes:

`- exempt-branch-touches-code: <fixed text> "apps/%C3%A9.ts"`

## Inputs that stop the check with exit code 2

Exit code 2 means the check could not judge the PR. It never passes on bad input. Exit code 2 happens
on a docs or design head without a story ID when:

- the names file path is unset or empty;
- the names file is missing or cannot be read;
- the names file is not empty and its last byte is not NUL;
- the names file holds bytes that are not valid UTF-8.

It also happens when the policy file has a `docsOnlyExempt` folder entry without a `/` at the end, for
example `docs` instead of `docs/`. The job reports the key name in the message.

Story heads and the other exempt prefixes do not read the names file, so these cases do not affect them.
An empty names file means the PR changes no file, and the check passes.

Exit code 2 is not fixed by a new commit. Report it to the devops-engineer.

## How to read a failure

The check fails with a rule id and a short reason, for example `missing-closes`. The rule ids are:

| Rule id | Meaning |
| --- | --- |
| `missing-closes` | No `Closes #<issue>` line |
| `closes-not-first` | Another closing keyword comes before it |
| `missing-scenario-table` | No `| Scenario` table |
| `todo-marker` | TODO or TBD in the body |
| `title-id-mismatch` | Title ID differs from the branch ID |
| `title-format` | Title does not read `<ID>: <title>` |
| `unknown-branch-kind` | Branch name is not a known kind or exempt prefix |
| `exempt-branch-touches-code` | A `docs/` or `design/` PR changes a file that is not `CHANGELOG.md` or under `docs/`. The first such path is printed percent-encoded in double quotes |

The rule id `file-list-truncated` is still listed in the policy's rule set for the labelling step, but this
check never prints it.

## How to fix it

Edit the PR title or body on GitHub. The check runs again on each edit, and the newest run wins.
You do not need to push a new commit.

For `exempt-branch-touches-code`, a new commit is needed, because the changed files are what the check reads.
Move the code to a story branch with its own story ID, or remove the file from this PR. Then push the change.

## Changes to the check itself

The workflow file (`.github/workflows/pr-policy.yml`) still comes from the PR. A PR that changes the
workflow file runs its own changed workflow. Changes under `.github/` need Mohsin's approval (CODEOWNERS).

## How labelling works

The label job runs `main`'s copy of the labelling script and policy file, so a PR cannot switch off
its own label. Only the job that adds the label holds a token.

The label job is skipped for PRs from forks. Such PRs show a notice: "The security label is not added
automatically for fork PRs; a maintainer adds it by hand." A maintainer then adds the label by hand.

## Where the lists live

- Rules, exempt prefixes, the docs-only file list (`docsOnlyExempt`) and security paths: `.github/pr-policy.json`.
- Logic: `scripts/pr-policy.mjs`. Workflow: `.github/workflows/pr-policy.yml`.
- Security paths follow `CLAUDE.md` rule 5. Changes under `.github/` need Mohsin's approval (CODEOWNERS).

Not a required check on GitHub yet (Mohsin decides), but the merge gate refuses a story PR while it is red.
