Issue: #190

Epic: INFRA Infrastructure · Phase: P0 (step 1, build tooling) · Priority: MVP · Size: M
Persona: Mohsin (product owner, funds the build)
Journey step: enabler (build cost control)
PRD refs: BUILD-PLAN "Budget"; orchestrator "Phase end" (budget used per agent and model from the "Build spend" dashboard); dashboard brief `.plan/drafts/build-spend-dashboard-prompt.md` (Mohsin, 10 Dec 2026)
Owner agent: devops-engineer
Lanes: devops-engineer, test-engineer
Security review: no (reads build telemetry only; the privacy rule below is tested)

## Story

As Mohsin, I want one dashboard that shows what the build has cost by phase, by agent, by model and by every combination of them, with a forecast, so that I can see where the money goes and act before a budget runs out.

## Context

The current `infra/grafana/dashboards/build-spend.json` shows little detail. P0 reached its budget before Mohsin was told, and the breakdown had to be queried by hand. The data already exists in Prometheus (inside the `otel-lgtm` service): `claude_code_cost_usage_total` (USD) and `claude_code_token_usage_total` (`type`: input, output, cacheRead, cacheCreation), labelled `agent_name` (empty for the orchestrator's main session), `model`, `effort`, `query_source`, `session_id`, plus `claude_code_active_time_total`, `claude_code_session_count_total`, `claude_code_commit_count_total`, `claude_code_pull_request_count_total`, `claude_code_lines_of_code_count_total`. The same series also carry `user_email`, `user_id`, `user_account_id`, `user_account_uuid` and `organization_id`, which must never appear on the dashboard. The full design brief is the dragon prompt in this issue's comments.

## Acceptance criteria

```gherkin
@INFRA-05 @unit
Scenario: Headline figures for the selected phase
  Given the dashboard file
  Then its first row shows phase spend against budget with percentage and dollars left, spend today, spend in the last 7 days, dollars per active hour, the forecast landing spend for the phase with the date the budget runs out, total project spend, and Fable spend against the Fable cap

@INFRA-05 @unit
Scenario: Spend broken down by phase, agent, model and their combinations
  Given the dashboard file
  Then it has a phase table (dates, budget, spend, percentage, left, forecast, verdict)
  And an agent table (dollars, share, runs, average and median per run, most expensive run, tokens in and out, cache-read share, active hours, dollars per pull request)
  And spend and tokens by model, with Fable against its cap over time
  And matrices of agent by model, agent by effort, phase by agent, model by phase, and agent by day
  And a table of the 20 most expensive sessions with agent, model, effort, start, duration, dollars and tokens

@INFRA-05 @unit
Scenario: Every panel can be sliced
  Given the dashboard file
  Then it defines variables for phase, agent, model and effort
  And every spend and token query filters by the agent, model and effort variables

@INFRA-05 @unit @security
Scenario: No personal or account data on the dashboard
  Given the dashboard file
  Then no query, legend, variable, table column, override or link names user_email, user_id, user_account_id, user_account_uuid or organization_id

@INFRA-05 @unit
Scenario: The orchestrator is named
  Given the dashboard file
  Then a series whose agent_name is empty is shown as "orchestrator"

@INFRA-05 @integration
Scenario: The figures reconcile with the budget gate
  Given Prometheus with build telemetry for the current phase window
  When the dashboard's phase total, the sum of its agent breakdown and the sum of its model breakdown are queried
  Then all three equal the budget gate's own query for the same window to the cent

@INFRA-05 @integration
Scenario: A silent exporter is visible
  Given the claude-code scrape target is down
  Then the dashboard's telemetry health panel shows "Not reporting" with the time of the last sample
```

## Definitions and values

| Term or number in a scenario | Value or link |
| --- | --- |
| Phase window | from the phase's `started_at` in `docs/phase.json` to the next phase's `started_at`, or now |
| Phase budget, Fable cap | `.claude/budget.json` (`phases.<P>.budget_usd`, `fable_cap_usd`); read only, never edited |
| Budget gate's query | `sum(increase(claude_code_cost_usage_total[<window>]))`, as in `.claude/hooks/budget-gate.sh` |
| Forecast landing spend | phase spend so far plus the last 7 days' daily average times the days left in the phase's planned weeks (`BUILD-PLAN.md`) |
| Verdict | "on track" under 80% of budget, "watch" from 80%, "over" from 100%; the same colours everywhere |
| Kept current | phase windows and budgets in the dashboard are generated from `docs/phase.json` and `.claude/budget.json` by a script, and a check fails when the committed dashboard differs from the generated one |

## Checkable rules

- [ ] The dashboard is provisioned from the repo and read-only in the Grafana UI (checked by: unit test on provisioning config)
- [ ] Fixed colours per model and per agent across every panel; dollars to 2 decimal places; tokens in millions; UK dates (checked by: unit test)
- [ ] Every panel has a plain-English description of what good looks like (checked by: unit test)

## Work by lane

| Agent | Delivers | Makes these scenarios pass | May touch |
| --- | --- | --- | --- |
| devops-engineer | The new dashboard, its generator script and drift check, the provisioning, and a full-page screenshot at 1280 px with real P0 data in the PR | All seven | `infra/grafana/**`, `infra/otel-lgtm/**`, `scripts/spend-dashboard/**`, root `package.json` scripts entry |
| test-engineer | The failing tests first: unit tests that read the dashboard JSON; integration tests against a Prometheus fixture with known samples | All seven (tests) | test files next to `scripts/spend-dashboard/**` and `infra/grafana/**`, `packages/testing/**` |

## Interfaces

- Prometheus HTTP API at `PROMETHEUS_URL` (default `http://localhost:9090`); Grafana provisioning in `infra/otel-lgtm/dashboards.yaml`. No tables, endpoints, socket events or jobs.

## Security and privacy

- Personal data touched: the telemetry series carry Mohsin's email and account IDs; the dashboard aggregates them away and never shows them (tested).
- Abuse cases: none (local only, behind the stack).

## Test approach

- Unit tests on the dashboard JSON (structure, queries, variables, privacy, formatting).
- Integration test against a Prometheus fixture with synthetic samples, comparing the dashboard's queries with the budget gate's query.
- @perf: none · @eval: none

**Out of scope:** changing Claude Code's telemetry settings (`~/.claude/settings.json`, Mohsin's; a `phase` resource attribute is recommended to him separately); alerting; editing `.claude/**`.
**Depends on:** INFRA-02a (#10) (merged)
**Open questions:** none known
**Docs impact:** a short "Reading the build spend dashboard" section in `docs/ops/` (docs-writer, after merge)
**Test mapping:** `tests/infra/INFRA-05.static.test.mjs` (@unit, one `describe` per scenario and one for the checkable rules, incl. generator drift check), `tests/infra/INFRA-05.prometheus.test.mjs` (@integration, throwaway Prometheus with synthetic samples; reconcile, slicing, privacy at runtime, orchestrator naming, silent exporter), helpers and the pinned contract (path, panel titles, columns, variables) in `tests/infra/lib/spend-dashboard.mjs`. Panels are found by exact title.

