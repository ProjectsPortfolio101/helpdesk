#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Edit|Write). CLAUDE.md and BUILD-PLAN.md are changed only by the
# orchestrator (main session), on a meta/* branch, through a PR that Mohsin approves (CODEOWNERS).
# Sub-agents report the change they need instead. Exit 2 blocks the call. Requires jq.
set -euo pipefail
path=$(jq -r '.tool_input.file_path // .tool_input.path // empty')
[ -z "$path" ] && exit 0
case "$(basename "$path")" in
  CLAUDE.md|BUILD-PLAN.md)
    echo "BLOCKED: only the orchestrator proposes changes to $(basename "$path"). Report the change you need instead." >&2
    exit 2;;
esac
exit 0
