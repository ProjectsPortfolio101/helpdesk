#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Bash): sub-agents never merge, mark PRs ready, approve, or close,
# and never change story issues or the project board (the orchestrator owns the backlog).
set -euo pipefail
cmd=$(jq -r '.tool_input.command // empty')
if printf '%s' "$cmd" | grep -Eq 'merge-gate\.sh|gh[[:space:]]+pr[[:space:]]+(merge|ready|close)|pulls/[0-9]+/merge|gh[[:space:]]+pr[[:space:]]+review[^|;&]*--approve'; then
  echo "BLOCKED: only the orchestrator merges or marks PRs ready. Report back instead." >&2
  exit 2
fi
if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+(issue[[:space:]]+(create|edit|close|reopen|delete|transfer|comment|lock|pin)|project[[:space:]]|label[[:space:]]+(create|edit|delete))|scripts/board\.sh'; then
  echo "BLOCKED: only the orchestrator changes issues and the project board. Report back instead." >&2
  exit 2
fi
exit 0
