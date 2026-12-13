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

## Budget warnings

The dashboard and Grafana warn you when the current phase or the Fable cap nears its limit. The
warnings stay inside Grafana. Nothing is sent by email, phone or chat. You chose this on 10 Dec 2026.

### What the status row says

The top row has two panels: **Phase budget status** and **Fable cap status**. Each shows one of three
phrases, in words and in colour:

- **Within budget** (blue): under 80% of the limit.
- **Warning: 80% reached** (amber): 80% or more, but under 100%.
- **Stopped: 100% reached** (red): 100% or more.

Each panel also shows the dollars spent and the limit. The phase panel uses the budget for the current
phase in `.claude/budget.json`. The Fable cap panel counts Fable model spend over the last 120 days.

### The four alerts

Grafana holds four alert rules: **Phase P0 budget at 80%**, **Phase P0 budget at 100%**, **Fable cap at
80%** and **Fable cap at 100%**. The phase name follows `docs/phase.json`.

To see them:

1. Open `http://localhost:3001`.
2. Open the menu, then choose **Alerting** and **Alert rules**.
3. Open the folder **Build spend**, then the group **build-spend-budget**. The group is collapsed until you open it.

A fired alert stays in the list until its condition clears.

### What each level means for the build

- At 80% of the phase budget, the budget gate asks you to approve each new delegation (each time the
  orchestrator hands work to an agent).
- At 100%, the budget gate stops new delegations.
- To raise a limit, edit `.claude/budget.json`. No restart is needed. The alerts update within about 90 seconds.

### How quickly the alerts change

A change to `.claude/budget.json` or `docs/phase.json` usually reaches the alerts in under a minute. Testing
measured 27 to 58 seconds. Allow up to about 90 seconds.

A small service called `alert-reload` tells Grafana to read the new rules. It runs with the rest of the
stack, so you do not need to touch it.

After you edit a limit or start a new phase, a fired alert can show **Normal** for under a minute while
Grafana reloads. If spend is still over the line, the alert fires again.

Starting a new phase in `docs/phase.json` clears the old phase's alerts within about 15 seconds. The Fable
cap alerts are not affected.

### Why a warning can stay on

Spend is a running total. It does not fall when the work stops, so a quiet day does not clear an alert.
An alert clears only when spend is back under its line, or when the limit is raised. In practice, raising
the limit is how a warning clears.
