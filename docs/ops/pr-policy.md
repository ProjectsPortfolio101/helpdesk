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

## How to fix it

Edit the PR title or body on GitHub. The check runs again on each edit, and the newest run wins.
You do not need to push a new commit.

## How labelling works

The label job runs `main`'s copy of the labelling script and policy file, so a PR cannot switch off
its own label. Only the job that adds the label holds a token.

The label job is skipped for PRs from forks. Such PRs show a notice: "The security label is not added
automatically for fork PRs; a maintainer adds it by hand." A maintainer then adds the label by hand.

## Where the lists live

- Rules, exempt prefixes and security paths: `.github/pr-policy.json`.
- Logic: `scripts/pr-policy.mjs`. Workflow: `.github/workflows/pr-policy.yml`.
- Security paths follow `CLAUDE.md` rule 5. Changes under `.github/` need Mohsin's approval (CODEOWNERS).

Not a required check on GitHub yet (Mohsin decides), but the merge gate refuses a story PR while it is red.
