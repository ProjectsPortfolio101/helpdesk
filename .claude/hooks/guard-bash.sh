#!/usr/bin/env bash
# PreToolUse hook (Bash). Blocks commands that would bypass the build guardrails.
# Exit 2 blocks the command and shows stderr to Claude. Requires jq.
set -euo pipefail
cmd=$(jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && exit 0

block() { echo "BLOCKED by guard-bash: $1. See CLAUDE.md rules." >&2; exit 2; }
has() { printf '%s' "$cmd" | grep -Eq -- "$1"; }
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")

# 1. No pushes to main, no force pushes
if has 'git[[:space:]]+push'; then
  has '(^|[[:space:]:/])(main|master)([[:space:]]|$)' && block "push to main is not allowed; push your story branch"
  has '(--force|--force-with-lease|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[A-Za-z])' && block "force push is not allowed"
  [ "$branch" = "main" ] && block "you are on main; switch to story/<ID>-<slug>"
fi

# 2. No commits on main, no skipping git hooks
if has 'git[[:space:]]+commit' && [ "$branch" = "main" ]; then
  block "commit on main; create story/<ID>-<slug> first"
fi
has '--no-verify|core\.hooksPath' && block "skipping git hooks is not allowed"

# 3. Merges only through scripts/merge-gate.sh
has 'gh[[:space:]]+pr[[:space:]]+merge|pulls/[0-9]+/merge' && block "merge only through scripts/merge-gate.sh (orchestrator)"
if has 'git[[:space:]]+(merge|rebase|cherry-pick)' && [ "$branch" = "main" ]; then
  block "never change main locally; update your story branch with 'git merge origin/main' instead"
fi

# 4. Repository settings and branch protection belong to Mohsin
has 'branches/[^[:space:]]+/protection|gh[[:space:]]+repo[[:space:]]+(edit|delete)|gh[[:space:]]+secret' && block "repository settings and secrets are Mohsin's"

# 4b. The backlog: issues, labels, milestones and the board are never deleted or restructured
has 'gh[[:space:]]+issue[[:space:]]+(delete|transfer)|gh[[:space:]]+label[[:space:]]+(delete|edit)|gh[[:space:]]+project[[:space:]]+(delete|close|field-delete|item-delete|unlink)' && block "deleting or restructuring issues, labels or the board is Mohsin's"
has 'gh[[:space:]]+api[^|;&]*(-X|--method)[[:space:]]*DELETE[^|;&]*/(issues|labels|milestones)' && block "deleting issues, labels or milestones is Mohsin's"

# 5. Secrets
has '(cat|less|more|head|tail|grep|rg|sed|awk|cp|scp|base64|xxd|source)[^|;&]*\.env([[:space:]]|$|\.(local|production|development|prod|dev))' && block "reading .env files is not allowed"
has '(^|[;&|[:space:]])(printenv|env)([[:space:]]*$|[[:space:]]*[|;&])' && block "printing the environment is not allowed"
has 'echo[[:space:]]+"?\$\{?[A-Z_]*(KEY|SECRET|TOKEN|PASSWORD)' && block "printing secrets is not allowed"

# 6. Destructive operations need a human
has 'docker[[:space:]]+(compose[[:space:]]+down[^|;&]*(-v|--volumes)|volume[[:space:]]+(rm|prune)|system[[:space:]]+prune)' && block "deleting Docker volumes needs Mohsin"
has 'git[[:space:]]+reset[[:space:]]+--hard[[:space:]]+origin/main|git[[:space:]]+clean[[:space:]]+-[a-zA-Z]*f' && block "destructive git command"
has 'DROP[[:space:]]+(DATABASE|SCHEMA)|TRUNCATE[[:space:]]' && block "destructive SQL outside migrations"

exit 0
