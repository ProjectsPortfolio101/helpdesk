#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Bash): sub-agents never merge, mark PRs ready, approve, or close,
# and never change story issues or the project board (the orchestrator owns the backlog).
# Reading, editing or linting scripts/board.sh is allowed (devops-engineer maintains it);
# running it is not.
set -euo pipefail
cmd=$(jq -r '.tool_input.command // empty')
if printf '%s' "$cmd" | grep -Eq 'merge-gate\.sh|gh[[:space:]]+pr[[:space:]]+(merge|ready|close)|pulls/[0-9]+/merge|gh[[:space:]]+pr[[:space:]]+review[^|;&]*--approve'; then
  echo "BLOCKED: only the orchestrator merges or marks PRs ready. Report back instead." >&2
  exit 2
fi
board_msg="BLOCKED: only the orchestrator changes issues and the project board. Report back instead."
# gh CLI commands that change issues, labels or projects.
if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+(issue[[:space:]]+(create|edit|close|reopen|delete|transfer|comment|lock|pin)|project[[:space:]]|label[[:space:]]+(create|edit|delete))'; then
  echo "$board_msg" >&2
  exit 2
fi
# Running board.sh: in command position (start, or after ; & | ( or $( ), optionally after
# VAR=value assignments and a launcher (bash, sh, zsh, env, exec, time, source, .), with any path.
if printf '%s' "$cmd" | grep -Eq '(^|[;&|(])[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|bash|sh|zsh|env|exec|time|source|\.)[[:space:]]+)*[^[:space:];&|()]*scripts/board\.sh'; then
  echo "$board_msg" >&2
  exit 2
fi
# The same changes made through the API: GraphQL mutations on issues, fields, labels or projects,
# and REST writes to issues, labels or milestones.
if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+api[^|;&]*mutation[^|;&]*(IssueField|ProjectV2|updateIssue|closeIssue|reopenIssue|addComment|LabelsToLabelable|LabelsFromLabelable)'; then
  echo "$board_msg" >&2
  exit 2
fi
if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+api[^|;&]*(-X|--method)[[:space:]]*(POST|PATCH|PUT|DELETE)[^|;&]*/(issues|labels|milestones)\b' \
  || printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+api[^|;&]*/(issues|labels|milestones)\b[^|;&]*(-X|--method)[[:space:]]*(POST|PATCH|PUT|DELETE)'; then
  echo "$board_msg" >&2
  exit 2
fi
exit 0
