Issue: #9
Epic: INFRA Infrastructure · Phase: P0 (step 1, first PR; Mohsin reviews and merges it himself) · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler (every journey runs on this pipeline)
PRD refs: BUILD-PLAN P0 step 1, PRD section 18 (SEC-04, SEC-05, QA-01, A11Y-05, PERF-04, PERF-05)
Owner agent: devops-engineer
Lanes: devops-engineer
Security review: no

## Story

As Mohsin, I want every pull request checked by CI on a working monorepo skeleton, so that nothing broken reaches main.

## Context

BUILD-PLAN P0 step 1. The very first build PR: there is no CI to pass yet, so Mohsin reviews and merges it himself. Afterwards he makes `verify` a required check (docs/guides/github-projects.md, step 7.3).

## Acceptance criteria

```gherkin
@INFRA-01 @unit
Scenario: Monorepo skeleton installs and builds
  Given a clean clone on macOS arm64 or Linux amd64 with Node 26 LTS and pnpm 12 (versions per docs/adr/0001-tech-stack.md)
  When I run pnpm install and pnpm verify
  Then both succeed on the empty apps and packages listed in CLAUDE.md

@INFRA-01 @unit
Scenario: CI runs on every pull request
  Given the verify workflow is on main
  When a pull request is opened or updated
  Then the workflow runs lint, typecheck, unit, integration, affected e2e, axe and bundle-size checks and reports one "verify" status

@INFRA-01 @unit
Scenario: A failing check blocks the pull request
  Given a pull request with a type error
  When CI runs
  Then "verify" fails and names the failing step

@INFRA-01 @unit @security
Scenario: Vulnerable dependencies fail the build
  Given a dependency with a high or critical advisory
  When CI runs pnpm audit and OSV
  Then "verify" fails naming the package

@INFRA-01 @unit @security
Scenario Outline: Secrets are caught before they land
  Given a commit containing a token-shaped string
  When <check> runs
  Then <result>

  Examples:
    | check                | result                 |
    | the pre-commit hook  | the commit is refused  |
    | CI gitleaks          | the check fails        |

@INFRA-01 @unit
Scenario: Lint runs on TypeScript 7
  Given a pull request with an unhandled promise in a .ts file
  When CI runs the lint step
  Then Oxlint's type-aware rules fail "verify" naming the file and line, with autofix off
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Token-shaped string | a string matching a gitleaks default rule, such as a GitHub token pattern |
| High or critical advisory | severity high or critical in pnpm audit or OSV |
| Node 26 LTS and pnpm 12 | exact versions in `docs/adr/0001-tech-stack.md`, pinned through `packageManager` in the root `package.json` and `engines` |
| The empty apps and packages listed in CLAUDE.md | `apps/api`, `apps/worker`, `apps/web`, `apps/widget`; `packages/api-spec`, `packages/domain`, `packages/db`, `packages/rules`, `packages/realtime`, `packages/email`, `packages/ai`, `packages/ui`, `packages/i18n`, `packages/typescript-config`, `packages/eslint-config`; each named `@helpdesk/<folder>` |
| One "verify" status | a single required status check named exactly `verify` on the pull request |

## Checkable rules

- [ ] `pnpm verify` locally runs the same checks as CI (checked by: review)
- [ ] Every workspace is named `@helpdesk/<folder>`, extends `@helpdesk/typescript-config`, and has no barrel files (checked by: review)
- [ ] `pnpm-lock.yaml` committed (checked by: review)
- [ ] TypeScript 7 strict; Oxlint (type-aware) plus a slim ESLint 10 layer for custom rules; Prettier (checked by: review)
- [ ] GitHub Actions pinned by commit SHA, workflow `permissions` least-privilege (default `contents: read`) (checked by: review)
- [ ] renovate.json covers the npm (pnpm), docker and github-actions ecosystems with a minimum release age, and pnpm's minimumReleaseAge is set in pnpm-workspace.yaml (checked by: review)
- [ ] The repository has no .github/dependabot.yml with version updates, and Dependabot security alerts stay enabled in the repository settings (checked by: review; the settings by Mohsin)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer | tooling, CI and the local stack | Monorepo skeleton installs and builds; CI runs on every pull request; A failing check blocks the pull request; Vulnerable dependencies fail the build; Secrets are caught before they land; Lint runs on TypeScript 7 | Its lane (`.github/workflows/**`, `lefthook.yml`, `turbo.json`, `pnpm-workspace.yaml`, `packages/typescript-config/**`, `packages/eslint-config/**`, root `package.json`, `scripts/**` except `merge-gate.sh` and `board.sh`), plus for this story only: `pnpm-lock.yaml`, `renovate.json`, `.github/dependabot.yml` (delete), `.gitignore` (add `node_modules`, build output), `.npmrc`, `.node-version`, root lint and format config (`.oxlintrc.json`, `.prettierrc*`, `eslint.config.*`), `.gitleaks.toml` if needed, and in each workspace listed in Definitions only `package.json`, `tsconfig.json` and one placeholder `src/index.ts` (no feature code). Not `tests/infra/**` (test-engineer), `docs/**`, `.claude/**`, `CLAUDE.md`, `.github/CODEOWNERS`. |

## Interfaces

- `pnpm-workspace.yaml`, `turbo.json`, `packages/typescript-config`, `packages/eslint-config`, `.github/workflows/verify.yml`, `lefthook.yml`, `renovate.json`. Stack and versions: `docs/adr/0001-tech-stack.md`. Workflows are CODEOWNERS-protected, so Mohsin approves.
- Tables, endpoints, socket events, ticket events, jobs and webhooks: none.
- Root scripts: `pnpm verify` (lint, typecheck, unit, integration, affected e2e, axe, bundle size, audit and OSV), plus one script per step so a failure names its step. Integration, e2e, axe and bundle-size steps are wired and pass with zero tests on the empty apps; PERF-04 and PERF-05 budgets are configured now and bite once there is code.
- Existing workflows stay: `secret-scan.yml` (gitleaks), `codeql.yml`, `weekly-summary.yml`. `verify.yml` must not duplicate gitleaks if `secret-scan` already reports it; say which in the PR.
- ADRs to read: `docs/adr/0001-tech-stack.md`.

## Test approach

- @unit in this story means a scripted check against a fixture, with no running app. No test runner exists until this story lands, so the tests are bash scripts: `tests/infra/INFRA-01.sh` (test-engineer lane), one function per scenario, each printing `@INFRA-01 <scenario title>: PASS|FAIL <reason>`, exit code non-zero if any fail. Dependencies: bash, git, jq and the tools this story installs; nothing new.
- Each check works in a throwaway `git clone` of the branch under a temp directory: it never edits the working tree, never pushes, and cleans up. Checks: (1) skeleton: `pnpm install --frozen-lockfile` then `pnpm verify` succeed, and every workspace in Definitions exists with its `@helpdesk/<folder>` name; (2) CI wiring: `verify.yml` runs on `pull_request` and reports one status named `verify` covering every step listed in the scenario (static check of the workflow file); (3) a `.ts` file with a type error makes `pnpm verify` exit non-zero and name the typecheck step; (4) adding a dependency version with a known high or critical advisory makes the audit step fail naming the package (needs network); (5) the pre-commit hook refuses a commit containing a token-shaped string, and the gitleaks command CI uses fails on it. The script builds the token at run time from parts, so the script itself never contains a token-shaped string and does not trip gitleaks; (6) an unhandled promise in a `.ts` file makes the lint step fail naming file and line, and the file is unchanged afterwards (autofix off).
- These checks run `pnpm verify` themselves, so they are not part of `verify` (that would recurse). They run in Mode 1, by devops-engineer before the PR leaves draft, and in Mode 2.
- Live CI evidence for Mode 2: the INFRA-01 PR's own run shows the single `verify` status. For "A failing check blocks the pull request", test-engineer may push a throwaway branch `ci-fixture/INFRA-01-type-error` and open a draft PR to observe a red `verify` naming typecheck; the orchestrator closes it and deletes the branch.
- Fixtures and seed data: none beyond the throwaway clones; synthetic people only if any appear (`@example.com`, `+44 7700 900xxx`)
- @perf: none
- @eval: none

**Non-functional links:** SEC-04, SEC-05, QA-01, A11Y-05, PERF-04, PERF-05
**Out of scope:** Docker compose services (INFRA-02); feature code
**Depends on:** none
**Open questions:** none blocking. After merge Mohsin (1) installs the Renovate GitHub app on the repository, (2) makes `verify` a required check (guide step 7.3).
**Docs impact:** `docs/ops/` setup steps; `docs/guides/github-projects.md` (it still says INFRA-01 adds a Dependabot npm block; Renovate replaces Dependabot version updates per ADR 0001). Both by docs-writer after merge.
**Test mapping:** all in `tests/infra/INFRA-01.sh` (run `bash tests/infra/INFRA-01.sh`): Monorepo skeleton installs and builds = `check_skeleton`; CI runs on every pull request = `check_ci_wiring`; A failing check blocks the pull request = `check_type_error`; Vulnerable dependencies fail the build = `check_vulnerable_dep`; Secrets are caught before they land, row "the pre-commit hook" = `check_secret_precommit`, row "CI gitleaks" = `check_secret_ci`; Lint runs on TypeScript 7 = `check_lint`

## Definition of Ready (orchestrator ticks before assigning)

- [x] Story follows `docs/stories/TEMPLATE.md`, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed
- [x] Size is S, M or L with at most 8 scenarios; anything larger has been split
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked


---
_Generated by [Claude Code](https://claude.ai/code)_

