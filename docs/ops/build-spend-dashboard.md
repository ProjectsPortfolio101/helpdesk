# Reading the build spend dashboard

The "Build spend" dashboard shows what the build has cost so far: by phase, agent, model and effort.

## How to open it

1. Start the local stack with `docker compose up`, or `pnpm stack:up`.
2. Open `http://localhost:3001` in your browser.
3. Choose the dashboard called **Build spend**. You do not need to sign in to look at it.

## What the headline row means

The first row shows ten numbers for the phase you have selected:

- **Phase spend against budget**: the percentage used and the dollars left.
- **Spend today** and **spend in the last 7 days**.
- **Dollars per active hour**: what an hour of Claude Code work costs.
- **Forecast**: the amount the phase is likely to spend by its end.
- **Budget runs out on**: the date the forecast reaches the budget.
- **Total project spend**.
- **Fable spend against the Fable cap**: the project-wide limit on Fable spend.

A phase is "on track" below 80% of its budget, "watch" from 80%, and "over" from 100%. The colour
follows the same rule on every panel. The label is based on spend so far, not on the forecast, so a
phase can read "on track" while its forecast is over budget.

## Using the filters

Use the phase links at the top to choose a phase. Keep the time range on the current phase, because
an open phase counts the time range you have picked. Closed phases do not change with the range.

Use the **phase**, **agent**, **model** and **effort** menus to narrow the spend panels. Choose "All"
to clear a filter. An agent with no name in the records appears as "orchestrator".

The two **Fable cap** panels ignore all four filters on purpose. The cap covers the whole project, so
they always show all Fable spend.

## Figures shown as n/a

- **Forecast** and **Budget runs out on** show n/a until the phase has two days of data. After that,
  the forecast uses the last 7 days' average, which can include spend from before the phase started.
- **Active hours** and **Dollars per pull request** in the agent table show n/a. The records do not
  say which agent made a pull request or was active, so no agent can be credited. The project-wide
  "Dollars per pull request (all agents)" panel still works.

## If the dashboard looks stale

The dashboard updates itself about every 15 seconds when the budget or phase files change. If the
figures look old, or the phase or planned weeks look wrong, restart the service:

```
docker compose restart spend-dashboard
```

Restart it after you edit the planned weeks in `BUILD-PLAN.md`, because that file is read as a single
copy. Editing `docs/phase.json` or `.claude/budget.json` needs no restart.
