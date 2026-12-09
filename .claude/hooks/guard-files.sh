#!/usr/bin/env bash
# PreToolUse hook (Read|Edit|Write). Blocks secret files, and edits to guardrail files.
# Exit 2 blocks the call and shows stderr to Claude. Requires jq.
set -euo pipefail
input=$(cat)
tool=$(printf '%s' "$input" | jq -r '.tool_name')
path=$(printf '%s' "$input" | jq -r '.tool_input.file_path // .tool_input.path // empty')
[ -z "$path" ] && exit 0
base=$(basename "$path")

case "$base" in
  .env.example) ;;
  .env|.env.*|*.pem|*.key|id_rsa*|id_ed25519*|*.p12|*.p8)
    echo "BLOCKED by guard-files: $base may contain secrets. Use .env.example placeholders." >&2
    exit 2;;
esac

# Sub-agents work in git worktrees under .claude/worktrees/<name>/. Judge a path inside a worktree
# by its place in the repository (the part after the worktree folder), so ordinary files there are
# editable, while the worktree's own .claude/, CLAUDE.md and other guardrail files stay blocked.
# A ".." segment could climb out of a worktree into the real .claude/, so writes using one are refused.
if [ "$tool" != "Read" ]; then
  case "$path" in
    ../*|*/../*|*/..|..)
      echo "BLOCKED by guard-files: use a path without '..' segments." >&2
      exit 2;;
  esac
fi
rel=$path
case "$path" in
  */.claude/worktrees/*/*) rel="/${path#*/.claude/worktrees/*/}";;
esac

if [ "$tool" != "Read" ]; then
  case "$rel" in
    */.claude/*|*/CLAUDE.md|*/.github/CODEOWNERS|*/scripts/merge-gate.sh|*/docs/gates/*-SIGNED.md)
      echo "BLOCKED by guard-files: $path is a guardrail file. Only Mohsin edits it." >&2
      exit 2;;
  esac
fi
exit 0
