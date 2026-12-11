#!/usr/bin/env bash
# PreToolUse hook (Bash). Blocks commands that would bypass the build guardrails.
# Exit 2 blocks the command and shows stderr to Claude. Requires jq.
set -euo pipefail
cmd=$(jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && exit 0

block() { echo "BLOCKED by guard-bash: $1. See CLAUDE.md rules." >&2; exit 2; }
has() { printf '%s' "$cmd" | grep -Eq -- "$1"; }
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")

# 1. No pushes to main, no force pushes. Only a real "git push" invocation counts: push-check.py
# parses the command (quotes, heredocs, comments, $( ), bash -c) and reports MAIN when a refspec
# targets main or master (origin main, HEAD:main, +main, :main, refs/heads/main), FORCE for --force,
# --force-with-lease, -f or a +refspec, and PUSH for any real push. Text that merely mentions
# "git push origin main" (a comment, a commit message, a heredoc) is not a push. If the parser is
# missing or cannot read the command, fall back to the old coarse text match, which blocks more.
if has 'git[[:space:]]([^|;&]*[[:space:]])?push([[:space:]]|$)|git[[:space:]]+push'; then
  push_check="$(dirname "${BASH_SOURCE[0]}")/push-check.py"
  push=$(printf '%s' "$cmd" | python3 -I "$push_check" 2>/dev/null || echo PARSE_ERROR)
  case " $push " in *" PARSE_ERROR "*) push_coarse=yes ;; *) push_coarse=no ;; esac
  if [ "$push_coarse" = yes ]; then
    has '(^|[[:space:]:/])(main|master)([[:space:]]|$)' && block "push to main is not allowed; push your story branch"
    has '(--force|--force-with-lease|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[A-Za-z])' && block "force push is not allowed"
    [ "$branch" = "main" ] && block "you are on main; switch to story/<ID>-<slug>"
  else
    case " $push " in *" MAIN "*) block "push to main is not allowed; push your story branch" ;; esac
    case " $push " in *" FORCE "*) block "force push is not allowed" ;; esac
    case " $push " in *" PUSH "*) [ "$branch" = "main" ] && block "you are on main; switch to story/<ID>-<slug>" ;; esac
  fi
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
# Destructive SQL is blocked when the command runs SQL: a Postgres client or docker exec (in command
# position, so a comment or PR body that only mentions them does not count), or inline code for an
# interpreter. Text that merely discusses these statements, such as a review comment, is allowed.
# Quoted strings are removed first when looking for those commands, so text inside quotes is never
# mistaken for a command. The destructive words are still searched for in the full command.
uq=$(printf '%s' "$cmd" | perl -0pe 's/\x27[^\x27]*\x27//g; s/"(?:[^"\\]|\\.)*"//g')
has_uq() { printf '%s' "$uq" | grep -Eq -- "$1"; }
cmdpos='(^|[;&|(]|\$\()[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|bash|sh|zsh|env|exec|time|command|nohup|xargs|sudo|\.)[[:space:]]+)*'
runs_sql=no
has_uq "${cmdpos}([^[:space:];&|()]*/)?(psql|pgcli|pg_restore)([[:space:]]|$)" && runs_sql=yes
has_uq "${cmdpos}docker[[:space:]]+([^|;&]*[[:space:]])?exec[[:space:]]" && runs_sql=yes
has_uq "${cmdpos}(eval|ssh|kubectl[[:space:]]+([^|;&]*[[:space:]])?exec)([[:space:]]|$)" && runs_sql=yes
has_uq "${cmdpos}([^[:space:];&|()]*/)?(node|tsx|bun|deno|python3?|bash|sh|zsh|dash|ksh)[[:space:]]+([^|;&]*[[:space:]])?(-e|--eval|-p|--print|-c|eval)([[:space:]]|$)" && runs_sql=yes
if [ "$runs_sql" = yes ] && has '([Dd][Rr][Oo][Pp][[:space:]]+([Dd][Aa][Tt][Aa][Bb][Aa][Ss][Ee]|[Ss][Cc][Hh][Ee][Mm][Aa])|[Tt][Rr][Uu][Nn][Cc][Aa][Tt][Ee][[:space:]])'; then
  block "destructive SQL outside migrations"
fi

exit 0
