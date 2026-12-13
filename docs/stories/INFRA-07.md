Issue: #217

Epic: INFRA Infrastructure · Phase: P0 (build tooling) · Priority: MVP · Size: S
Persona: Mohsin (product owner, funds the build)
Journey step: enabler (build cost control)
PRD refs: BUILD-PLAN "Budget"; INFRA-05 (#190, the "Build spend" dashboard); `.claude/budget.json`; `.claude/hooks/budget-gate.sh`
Owner agent: devops-engineer
Lanes: devops-engineer, test-engineer
Security review: no (reads build telemetry only)

## Story

As Mohsin, I want the "Build spend" dashboard to warn me as soon as a phase or the Fable cap nears its limit, so that I never again find out about 80% only after the budget has run out.

## Context

In P0 the 80% point passed unseen and spend reached 100% before Mohsin knew. Mohsin chose on 10 Dec 2026 that warnings stay inside Grafana (no new outside service): they must be impossible to miss when he opens Grafana. The budget amounts live in `.claude/budget.json` (only Mohsin edits it) and the current phase and its start in `docs/phase.json`; the INFRA-05 generator (`scripts/spend-dashboard/generate.mjs`) already reads both and rebuilds the dashboard when they change.

## Acceptance criteria

- [ ] Grafana alert rules fire at 80% and at 100% of the current phase's budget, and at 80% and 100% of `fable_cap_usd`, using the same spend query and window as `budget-gate.sh` (checked by: runtime test against a seeded Prometheus).
- [ ] The thresholds come from `.claude/budget.json` and the phase from `docs/phase.json`; changing either updates the rules without a restart, as the dashboard does today (checked by: runtime test).
- [ ] The top of the "Build spend" dashboard shows a full-width status row: "Within budget", "Warning: 80% reached" or "Stopped: 100% reached", for the phase and for the Fable cap, with the dollar figures; it uses words as well as colour (checked by: runtime test and screenshot).
- [ ] Opening Grafana at `http://localhost:3001` lands on the "Build spend" dashboard (checked by: runtime test).
- [ ] An alert that fires stays visible in Grafana's alert list until the spend is back under the threshold or the budget is raised (checked by: runtime test).
- [ ] `docs/ops/build-spend-dashboard.md` explains the warnings in plain English (checked by: review).

## Out of scope

Push, email or chat notifications (Mohsin chose Grafana only); changing budget amounts; product (not build) monitoring.

## Interfaces

- Reads: Prometheus `claude_code_cost_usage_total` (same query and window as `.claude/hooks/budget-gate.sh`); `.claude/budget.json` (phase budgets, `fable_cap_usd`); `docs/phase.json` (`current_phase`, `started_at`).
- Writes: Grafana provisioning under `infra/grafana/**` or `infra/otel-lgtm/**` (alert rules, home dashboard setting), the generated "Build spend" dashboard (`scripts/spend-dashboard/generate.mjs`).
- No product tables, endpoints, socket events or jobs.

## Security and privacy

Build telemetry only; no personal data. Alert text carries figures only (phase, dollars, percentage). No new outside service, no new dependency without saying why in the PR (CLAUDE.md rule 9). Never read or write `.env*` other than `.env.example`.

## Test approach

`node --test` in `tests/infra/`, in the style of INFRA-05: static tests for the provisioned rules and dashboard JSON (`pnpm test:infra-static`); runtime tests against a seeded Prometheus (`pnpm test:infra-prometheus`) for the thresholds firing and clearing, and for a changed `.claude/budget.json` or `docs/phase.json` taking effect without a restart (use a temporary copy, never the real file). Screenshot of the status row at 1280 px committed under `infra/grafana/`.

## Work by lane

| Agent | Delivers | Criteria it makes pass | Paths it may touch |
| --- | --- | --- | --- |
| devops-engineer (owner) | Alert rules, status row, Grafana home dashboard, reload without restart | 1 to 5 | `scripts/spend-dashboard/**`, `infra/grafana/**`, `infra/otel-lgtm/**`, `docker-compose.yml` |
| docs-writer | Plain-English section on the warnings | 6 | `docs/ops/build-spend-dashboard.md` |

Known risk: Grafana reads file-provisioned alert rules only at start-up; criterion 2 needs a reload route (for example the admin provisioning reload API or thresholds supplied as data), chosen and explained by devops.


**Test mapping:** `tests/infra/INFRA-07.static.test.mjs` (@unit, run by `test:infra-static`): criterion 1 (four rules found by title: Phase or Fable plus 80% or 100%; spend metric; Fable filter over 120d; `for` at most 2 minutes; alert text has $ and % and no identity labels; no outside contact point), criterion 3 (panels "Phase budget status" and "Fable cap status" at the top, full width, three exact status words each with a colour, USD figures, `infra/grafana/build-spend-status-1280px.png` is 1280 px wide), criterion 4 (compose `GF_DASHBOARDS_DEFAULT_HOME_DASHBOARD_PATH` resolves to `build-spend.json`), criterion 5 (no-data and error states keep the last state or alert). `tests/infra/INFRA-07.prometheus.test.mjs` (@integration, run by `test:infra-prometheus`): throwaway Prometheus with synthetic spend; criterion 1 Examples (scope phase/fable x 79, 81, 99, 101% = 8 rows, each also checks the other scope stays quiet), criterion 2 (budget.json phase budget, `fable_cap_usd` and `current_phase` edited on a temp copy while the generator's watch loop runs; the rule outcome must follow), criterion 3 (6 rows: phase/Fable x 50, 90, 105%: the words and the dollar figures), criterion 5 (quiet exporter, budget raised, new phase), criterion 4 live (the real `otel-lgtm` service started from `docker-compose.yml` in a throwaway project; `GET /api/dashboards/home` must be "Build spend"). Helpers and the pinned contract (rule discovery by content in JSON provisioning files under `infra/`, rule evaluator, status titles and words) in `tests/infra/lib/budget-warnings.mjs`. Criterion 6 is checked by review.
