#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Bash): sub-agents never merge, mark PRs ready, approve, or close.
set -euo pipefail
cmd=$(jq -r '.tool_input.command // empty')
if printf '%s' "$cmd" | grep -Eq 'merge-gate\.sh|gh[[:space:]]+pr[[:space:]]+(merge|ready|close)|pulls/[0-9]+/merge|gh[[:space:]]+pr[[:space:]]+review[^|;&]*--approve'; then
  echo "BLOCKED: only the orchestrator merges or marks PRs ready. Report back instead." >&2
  exit 2
fi
exit 0
