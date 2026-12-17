#!/usr/bin/env bash
# PreToolUse hook (Agent). Compares this phase's Claude Code spend with .claude/budget.json
# (amounts, Mohsin only) using the phase and start time in docs/phase.json (orchestrator).
#   under 80%    -> allow
#   80% to 100%  -> ask Mohsin to approve the delegation
#   100% or more -> deny
# Fable delegations (architect, realtime-dev: D58) also check the separate Fable cap.
# Spend comes from Claude Code's OpenTelemetry metric, scraped by the Prometheus inside the
# otel-lgtm service of the local stack (docker-compose.yml, INFRA-02a), on port 9090.
# It is API-equivalent USD; on a subscription it is a proxy for usage limits, not a bill.
# Fails closed if Prometheus is unreachable. Mohsin can run `BUDGET_GATE=off claude` to bypass.
set -euo pipefail
input=$(cat)
[ "${BUDGET_GATE:-on}" = "off" ] && exit 0
cd "${CLAUDE_PROJECT_DIR:-.}"

B=.claude/budget.json
P=docs/phase.json
PROM=${PROMETHEUS_URL:-http://localhost:9090}
# With prometheus as the only exporter, Claude Code drops the USD unit from the name.
METRIC=${BUDGET_METRIC:-claude_code_cost_usage_total}
agent=$(printf '%s' "$input" | jq -r '.tool_input.subagent_type // "unknown"')

decide() {
  jq -n --arg d "$1" --arg r "$2" \
    '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:$d,permissionDecisionReason:$r}}'
  exit 0
}

phase=$(jq -r '.current_phase' "$P")
start=$(jq -r --arg p "$phase" '.started_at[$p]' "$P")
limit=$(jq -r --arg p "$phase" '.phases[$p].budget_usd' "$B")
fable_limit=$(jq -r '.fable_cap_usd' "$B")
[ "$start" = "null" ] && decide deny "Phase $phase has no started_at in $P. Orchestrator: record the phase start first."

now=$(date -u +%s)
start_s=$(date -u -j -f "%Y-%m-%dT%H:%M:%SZ" "$start" +%s 2>/dev/null || date -u -d "$start" +%s)
window=$(( now - start_s )); [ "$window" -lt 60 ] && window=60

q() {
  curl -fsS --max-time 5 --get "$PROM/api/v1/query" --data-urlencode "query=$1" \
    | jq -r '.data.result[0].value[1] // "0"'
}

if ! spent=$(q "sum(increase(${METRIC}[${window}s]))"); then
  decide deny "Budget gate cannot reach Prometheus at $PROM. Prometheus runs inside the otel-lgtm service: start the stack with 'pnpm stack:up' and check 'docker compose ps otel-lgtm' shows it healthy, or ask Mohsin."
fi
# No series at all means telemetry is off, and a budget of "0 spent" would be a lie. Fail closed.
series=$(curl -fsS --max-time 5 --get "$PROM/api/v1/query" --data-urlencode "query=count(${METRIC})" \
  | jq -r '.data.result | length') || series=0
[ "$series" = "0" ] && decide deny "No ${METRIC} in Prometheus, so spend cannot be measured. Telemetry must be on in ~/.claude/settings.json (README step 7) and the claude-code target UP at $PROM/targets (job claude-code, scraping port 9464 on this Mac). After 'pnpm stack:up', the first spend shows within a minute."
pct=$(awk -v s="$spent" -v l="$limit" 'BEGIN{printf "%d", (s/l)*100}')

if [ "$agent" = "architect" ] || [ "$agent" = "realtime-dev" ]; then
  fable=$(q "sum(increase(${METRIC}{model=~\"claude-fable.*\"}[120d]))") || fable=0
  if awk -v s="$fable" -v l="$fable_limit" 'BEGIN{exit !(s>=l)}'; then
    decide deny "Fable cap reached (\$${fable} of \$${fable_limit}). Ask Mohsin before using ${agent} again."
  fi
fi

[ "$pct" -ge 100 ] && decide deny "Phase $phase budget used: \$${spent} of \$${limit} (${pct}%). Stop and ask Mohsin to raise it in .claude/budget.json."
[ "$pct" -ge 80 ] && decide ask "Phase $phase is at ${pct}% of budget (\$${spent} of \$${limit}). Approve this delegation to ${agent}?"
exit 0
