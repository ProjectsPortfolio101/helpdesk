# Helpdesk + Live Chat

A multi-tenant helpdesk and live chat for SMBs with 2 to 25 agents, built with Claude Code by an
orchestrator and ten sub-agents from the approved PRD. Portfolio product of
[ProjectsPortfolio101](https://github.com/ProjectsPortfolio101). Demo data only.

Read `BUILD-PLAN.md` for how it is built, and `docs/prd/` for what is built.

```
CLAUDE.md                       rules every agent follows
BUILD-PLAN.md                   team, models, guardrails, phases, budgets, gates
.claude/settings.json           default agent, permissions, hooks, telemetry
.claude/agents/*.md             orchestrator + 10 sub-agents
.claude/hooks/*.sh              guard-bash, guard-files, no-merge, budget-gate
.claude/budget.json             budget per phase (you edit this)
scripts/merge-gate.sh           the only way a story PR reaches main
docs/prd/PRD.md                 the approved PRD (export of the Claude Doc)
docs/prd/feature-map.md         the signed-off feature map
docs/research/discovery.md      discovery decisions the PRD is built on
docs/guides/repo-setup.md       why the repo is laid out this way
docs/stories/TEMPLATE.md        story template, Definition of Ready and Done
docs/phase.json                 current phase and start time (orchestrator edits)
docs/gates/README.md            gates G0 to G4 and how you sign them
.github/CODEOWNERS              paths that need your approval (gate G2)
.github/pull_request_template.md
infra/observability/            Prometheus + Grafana so the budget gate works from day one
```

## One-time setup

The repo is `ProjectsPortfolio101/helpdesk` (public). The bootstrap commit is already on `main`.

1. **Organisation** (Settings of `ProjectsPortfolio101`): Authentication security, require two-factor
   authentication; Member privileges, base permissions **Read**.
2. **Bot account for the agents.** Create a second GitHub account (for example `portfolio101-bot`),
   invite it to the org, and give it **Write** on `helpdesk` only. GitHub does not let you approve
   your own pull requests, so the agents open PRs as the bot and you approve them (gate G2).
3. **Ruleset on `main`** (repo Settings, Rules, Rulesets, New branch ruleset): name `main`;
   enforcement Active; bypass list: **Organization admin**, mode **For pull requests only**; target
   the default branch; rules: restrict deletions, block force pushes, require a pull request with
   **0 required approvals**, **require review from Code Owners**, dismiss stale approvals, allowed
   merge method **Squash**. Code-owner review means you approve only PRs that touch the G2 paths in
   `.github/CODEOWNERS`; every other story PR is merged by the orchestrator through
   `scripts/merge-gate.sh` once CI, code review and QA pass. Add the required status check `verify`
   once INFRA-02 adds CI in P0.
4. **Security** (repo Settings, Advanced Security): Dependabot alerts on; secret scanning on with
   **push protection** on.
5. **Mac mini tools:** `brew install gh jq pnpm`, Docker Desktop, and Claude Code (latest).
6. **Clone and sign in as the bot:**
   `gh auth login` (as the bot), `gh repo clone ProjectsPortfolio101/helpdesk`, `cd helpdesk`,
   `chmod +x .claude/hooks/*.sh scripts/*.sh`.
7. **Budget telemetry.** Claude Code ignores telemetry settings in a repo's `.claude/settings.json`,
   so turn it on for your user on the Mac mini. Create or edit `~/.claude/settings.json` so it has:
   ```json
   {
     "env": {
       "CLAUDE_CODE_ENABLE_TELEMETRY": "1",
       "OTEL_METRICS_EXPORTER": "prometheus",
       "OTEL_LOG_TOOL_DETAILS": "1"
     }
   }
   ```
   (merge the `env` keys in if the file already exists). Then start Prometheus and Grafana:
   `docker compose -f infra/observability/docker-compose.yml up -d`.
   Prometheus is on <http://localhost:9090>, Grafana on <http://localhost:3001>. While a `claude`
   session runs, the `claude-code` target at <http://localhost:9090/targets> must be **UP**; the budget
   gate denies every delegation while there is no cost data. Check `.claude/budget.json` has the
   amounts you want.
8. **Merge gate:** add `export OWNER_LOGIN=mhussain101` to your shell profile.
9. **Phone:** install the GitHub app and sign in as yourself (not the bot). On the Mac, run `claude`,
   then `/remote-control`, and connect from the Code tab in the Claude app.
10. **Project board:** create the "Helpdesk build" board and give the bot the `project` scope, as in
    `docs/guides/github-projects.md` (about 15 minutes, once).
11. **Start:** in that session say *"Start P0 step 1."* The project default agent is the orchestrator.

## Your part during the build

- Review and merge the first PR (INFRA-01, which adds CI) yourself; the merge gate needs CI to exist.
- Reply "go" to each phase backlog (the phase milestone's issues on the board).
- Check the board's **Needs Mohsin** column; everything waiting on you is there.
- Approve `security` pull requests on GitHub (gate G2).
- Sign each gate by adding `docs/gates/<gate>-SIGNED.md` to the planning PR and merging it.
- Approve delegations when a phase passes 80% of its budget, or raise the budget.

## If something blocks

- *"Budget gate cannot reach Prometheus"*: start step 5. In an emergency, `BUDGET_GATE=off claude`
  bypasses the gate for that session.
- *"Phase P0 has no started_at"*: the orchestrator records it at phase start; ask it to.
- A hook blocks something you actually want done: do it yourself in a terminal. Agents cannot change
  `.claude/` or `CLAUDE.md`; you can.
- No cost data in Prometheus: check the metric name at <http://localhost:9090> (search
  `claude_code_cost`) and set `BUDGET_METRIC` if it differs from `claude_code_cost_usage_total`.
