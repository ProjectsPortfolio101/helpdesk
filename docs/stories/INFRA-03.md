Issue: #147

Epic: INFRA Infrastructure · Phase: P0 (step 2, wave 0, after gate G0) · Priority: MVP · Size: M
Persona: Mohsin (product owner)
Journey step: enabler (every story builds into this structure)
PRD refs: BUILD-PLAN P0, `docs/architecture/repo-structure.md` (approved 9 Dec 2026, decisions D1 to D5; amended by ARCH-06, #258)
Owner agent: devops-engineer
Lanes: devops-engineer, test-engineer, frontend-dev
Security review: no
Status: Ready (orchestrator, 13 Dec 2026). Re-refined against the step 2 plan (section 3, INFRA-03 "must add" items 1 to 6) and Mohsin's default 12 (11 Dec 2026: the two package skeletons move from the architect to devops-engineer; the owning agent may commit the root `pnpm-lock.yaml` change for dependencies its story names).

## Story

As Mohsin, I want the agreed folder structure and import rules in place before features are built, so that every agent builds into the same map and a wrong import fails CI.

## Context

New story from the repo structure plan (`docs/architecture/repo-structure.md` section 8), approved by Mohsin on 9 Dec 2026. It adds the `packages/services` and `packages/testing` workspaces (D1), the `e2e` and `evals` workspaces, and enforces the dependency rules with ESLint's built-in `no-restricted-imports` plus `scripts/check-boundaries.mjs`, with no new dependency (D2). It is wave 0 of step 2: every later step 2 story builds on it.

The step 2 plan added six things so later stories need no tooling change: the `better-auth` and `bullmq` boundary rules, three tenant-safety lint rules moved here from TEN-02, a Renovate rule for `better-auth`, subpath exports in `services` and `testing`, the shared test helpers in `packages/testing`, and the workspace-internal dependencies the dependency table allows.

## Acceptance criteria

```gherkin
@INFRA-03 @unit
Scenario: A forbidden import fails verify
  Given a file in apps/web imports @helpdesk/db
  When pnpm verify runs
  Then the lint step fails naming the boundary rule

@INFRA-03 @unit
Scenario: A forbidden workspace dependency fails verify
  Given apps/widget declares @helpdesk/ui as a dependency
  When pnpm verify runs
  Then check-boundaries fails naming the workspace and the package

@INFRA-03 @unit
Scenario: Theme tokens cannot drift
  Given packages/ui/src/styles/theme.css differs from docs/design/theme.css
  When pnpm verify runs
  Then check-tokens fails

@INFRA-03 @unit
Scenario: New workspaces build
  Given a clean clone
  When pnpm install and pnpm verify run
  Then @helpdesk/services, @helpdesk/testing, @helpdesk/e2e and @helpdesk/evals typecheck and test green
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Forbidden import, boundary rule | The dependency rules in `docs/architecture/repo-structure.md` ("Dependency rules"), enforced by ESLint `no-restricted-imports` blocks in `packages/eslint-config`, plus two package rules: only `apps/api/src/auth/**` imports `better-auth`; only `apps/worker/**` imports `bullmq` |
| Forbidden workspace dependency | A `package.json` dependency that the same dependency rules forbid, listed in `boundaries.json` and checked by `scripts/check-boundaries.mjs` |
| Differs (theme tokens) | Any byte difference between the two files as checked out (the repository stores text with LF line endings); no normalisation |
| New workspaces | `packages/services` (`@helpdesk/services`), `packages/testing` (`@helpdesk/testing`), `e2e` (`@helpdesk/e2e`), `evals` (`@helpdesk/evals`). `e2e` is a pnpm workspace; `scripts/e2e.sh` is brought in line with that (it currently says it is not) |
| Typecheck and test green | Each new workspace has a `typecheck` and a `test` script that pass with at least one real test (a smoke test is enough for `services`, `e2e` and `evals`; `testing` tests its helpers) |

## Checkable rules

- [ ] No new dependency for the boundary checks or the lint rules (decision D2); the lint rules use ESLint 10's own rule API in `packages/eslint-config` (checked by: review of `package.json` files and `pnpm-lock.yaml`)
- [ ] Inside a workspace, imports use relative paths up to one `../`, otherwise Node subpath imports `#src/*` (decision D5) (checked by: lint and review)
- [ ] New workspaces follow CLAUDE.md: own `package.json` named `@helpdesk/<folder>`, entry points via `exports` (no barrel files), extend `@helpdesk/typescript-config` (checked by: review)
- [ ] `packages/services` and `packages/testing` export by subpath pattern (for example `"./*": "./src/*.ts"`), as `packages/db` does for `./schema/*`, so later stories add files without editing `package.json` (checked by: a test importing a subpath of each)
- [ ] The two package boundary rules fail on a fixture each: `better-auth` imported outside `apps/api/src/auth/**`; `bullmq` imported outside `apps/worker/**` (checked by: lint fixture tests)
- [ ] Three tenant-safety lint rules, each failing on its own fixture (moved here from TEN-02, step 2 plan): no session-level `set_config` (only the transaction-local form `set_config(..., true)` is allowed); no `SET ROLE`; no `sql.raw` outside `packages/db/src/tenant.ts` (checked by: lint fixture tests, and the rules running in `pnpm verify`)
- [ ] `renovate.json` has a rule for `better-auth`: its own PR, never auto-merged, label `security`, exact version pin (checked by: `renovate-config-validator --strict` in CI and review)
- [ ] CI validates `renovate.json` with Renovate's own `renovate-config-validator --strict` (pinned version at least 7 days old, run through `npx` on Node 26, no new dependency in `package.json`), so an invalid config cannot reach `main` (Mohsin, 9 Dec 2026, after issue #140) (checked by: CI on a PR with a deliberately invalid `renovate.json`, and review)
- [ ] `packages/testing` ships the shared helpers later stories use: the containers helper (Postgres 18 and Valkey 9 through Testcontainers), `clock.ts` (a fake clock), and the two-tenant helper (two workspaces with a row each, for leak tests); each has its own test (checked by: `pnpm test --filter @helpdesk/testing`)
- [ ] The workspace-internal dependencies the dependency table allows are declared now (for example `@helpdesk/api-spec` on `@helpdesk/domain`, `@helpdesk/services` on `@helpdesk/db` and `@helpdesk/domain`), so later stories need no lockfile change for them; none the table forbids (checked by: `check-boundaries` and review)

## Work by lane

Order on the branch: test-engineer first (failing tests), then devops-engineer (owner), then frontend-dev.

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | `pnpm-workspace.yaml` entries for `e2e` and `evals`; `scripts/check-boundaries.mjs` and `boundaries.json`; `scripts/check-tokens.mjs`; the ESLint boundary blocks, the two package rules and the three tenant-safety rules in `packages/eslint-config`; the new `verify.sh` steps; the Renovate rule and the CI config check; the package skeletons of `packages/services` and `packages/testing` (`package.json` with subpath exports, `tsconfig.json`, a smoke test for `services`); the allowed workspace-internal dependencies; `scripts/e2e.sh` in line with `e2e` being a workspace | A forbidden import fails verify; A forbidden workspace dependency fails verify; Theme tokens cannot drift; New workspaces build (services and testing skeletons) | `pnpm-workspace.yaml`, `pnpm-lock.yaml`, root `package.json` (scripts only), `boundaries.json`, `scripts/check-boundaries.mjs`, `scripts/check-tokens.mjs`, `scripts/verify.sh`, `scripts/e2e.sh`, `renovate.json`, `.github/workflows/verify.yml` (the Renovate config step), `packages/eslint-config/**`, `packages/services/{package.json,tsconfig.json,src/index.test.ts}`, `packages/testing/{package.json,tsconfig.json}`, the `dependencies` field of `apps/*/package.json` and `packages/*/package.json` |
| test-engineer (first on the branch) | The failing tests for the four scenarios and the fixture tests for the rules above; the `e2e/` and `evals/` workspace skeletons (each with a smoke test); the `packages/testing` helpers (containers, `clock.ts`, two-tenant helper) with their tests; `docs/stories/INFRA-03.md` | all four (tests); New workspaces build (e2e, evals and the testing helpers) | `e2e/{package.json,tsconfig.json,playwright.config.ts,specs/smoke.spec.ts}`, `evals/{package.json,tsconfig.json,src/smoke.test.ts}`, `packages/testing/src/**`, `**/*.test.ts`, `**/*.test.mjs`, test fixture files under `packages/eslint-config/fixtures/**` and `scripts/fixtures/**`, `docs/stories/INFRA-03.md` |
| frontend-dev | `packages/ui/src/styles/theme.css`, a byte-for-byte copy of `docs/design/theme.css`, exported from `@helpdesk/ui` | Theme tokens cannot drift (the copy that check-tokens compares) | `packages/ui/src/styles/theme.css`, `packages/ui/package.json` (`exports` only) |

## Interfaces

- Map and rules: `docs/architecture/repo-structure.md` (folder tree, dependency rules, templates in `docs/architecture/templates/`). Tables, endpoints, socket events, ticket events, jobs and webhooks: none.
- `pnpm verify` gains steps for `check-boundaries` and `check-tokens` (or runs them inside `lint`); the step names are the owner's choice and are listed in the PR.
- ADRs to read: 0001 (stack, supply chain), 0002 (only for the three tenant-safety rules: the transaction-local `app.tenant_id`).

## Security and privacy

- Personal data touched: none.
- Abuse cases: a later story setting `app.tenant_id` for the whole session, switching role, or building raw SQL from input (the three lint rules); `better-auth` or `bullmq` used where their boundaries forbid (the package rules); a compromised `better-auth` release auto-merged (the Renovate rule).
- Rule 5: no; the lint rules are tooling and do not touch the paths rule 5 names.

## Test approach

- @unit: each rule has a fixture file that breaks it and a test asserting that the check fails naming the rule. ESLint rules are tested with ESLint's `RuleTester` (or a lint run over the fixtures) in `packages/eslint-config`; the two scripts are tested with `node --test` (no new dependency). The test-engineer names the files in the test mapping.
- Fixtures and seed data: fixture files only; no data.
- @perf, @eval, @visual: none.

**Non-functional links:** none
**Out of scope:** feature code in the new workspaces; moving existing code (there is none yet); running Playwright against the full stack in CI (INFRA-02b); TEN-02's tenant context and helpers built on the testing package.
**Depends on:** INFRA-01 (#9), merged; gate G0 signed, merged 13 Dec 2026 (#259).
**Open questions:** none. Answered: the package skeletons move to devops-engineer (Mohsin, default 12, 11 Dec 2026); frontend-dev joins for the `theme.css` copy (Mohsin, 9 Dec 2026); `e2e` is a workspace (CLAUDE.md).
**Docs impact:** `docs/guides/` (how to add a workspace), docs-writer, after merge.
**Test mapping:** filled on the story branch in `docs/stories/INFRA-03.md`

## Definition of Ready (orchestrator ticks before assigning)

Result on 13 Dec 2026: 10 pass.

- [x] Story follows `docs/stories/TEMPLATE.md`, with persona, goal and benefit filled in
- [x] Acceptance criteria cover happy, alternative, error and permission paths (happy: new workspaces build; error: forbidden import, forbidden dependency, token drift; permission paths are not applicable to tooling)
- [x] Every scenario has the story tag, one level tag, a Given, one When and a Then
- [x] Every number, threshold and term in a scenario is in Definitions and values
- [x] Dependencies are merged or explicitly stubbed (INFRA-01 merged; G0 signed)
- [x] Size is S, M or L with at most 8 scenarios; anything larger has been split (M, 4 scenarios and 10 rules)
- [x] Owner agent is confirmed, and Work by lane lists every agent and path the story needs
- [x] Affected tables, endpoints, events and ADRs are named in Interfaces
- [x] Out of scope is filled in
- [x] Open questions that block it are answered, or the story is parked
