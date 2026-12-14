# PR policy check

The `pr-policy` check runs on every pull request to `main`. It reads the PR title and body and
compares them with the rules the merge gate uses, so a fault shows when the PR opens, not at merge.
It also adds the `security` label when a PR changes a security path.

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
- A branch with a story ID, such as `design/ARCH-04b-…`, keeps the story rules and is not exempt.
- GitHub lists at most 3,000 changed files for each PR. A PR with more than 3,000 files always fails,
  and a PR whose file list GitHub cut short fails with `file-list-truncated`.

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
| `exempt-branch-touches-code` | A `docs/` or `design/` PR changes a file that is not `CHANGELOG.md` or under `docs/`. The first such path is printed in double quotes |
| `file-list-truncated` | GitHub lists fewer files than the PR has, so the check cannot see them all |

## How to fix it

Edit the PR title or body on GitHub. The check runs again on each edit, and the newest run wins.
You do not need to push a new commit.

For the two file rules, a new commit is needed, because the changed files are what the check reads:

- `exempt-branch-touches-code`: move the code to a story branch with its own story ID, or remove the file
  from this PR. Then push the change.
- `file-list-truncated`: split the PR into smaller PRs, each under 3,000 files.

If the bad input is a missing or non-numeric file count, or an unreadable file list, the check stops with
exit code 2. It never passes on bad input. Report it to the devops-engineer; a new commit will not fix it.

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
