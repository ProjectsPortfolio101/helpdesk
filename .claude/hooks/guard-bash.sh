#!/usr/bin/env bash
# PreToolUse hook (Bash). Blocks commands that would bypass the build guardrails.
# Exit 2 blocks the command and shows stderr to Claude. Requires jq.
#
# Policy (meta/hardening v2, "Option B"): block whenever in doubt. This hook does not parse shell.
# It matches the raw command text, so a quote, a heredoc, a wrapper (timeout, sudo, xargs, find -exec),
# a backtick or `bash -c` cannot hide a command from it. The price is a false alarm when prose that
# mentions a forbidden command sits on the command line. Agents avoid that by keeping prose out of the
# command line: commit messages go in a file (`git commit -F <file>`), comment and PR bodies in a file
# (`--body-file <file>`).
# The hook also fails closed: Claude Code only blocks on exit code 2, so any failure inside it
# (jq missing, a tool crashing, an unset variable) must end in exit 2, never in a quiet pass.
set -euo pipefail
# ERR fires when a command fails under set -e, including a failed $( ) assignment such as jq.
trap 'echo "BLOCKED by guard-bash: the hook itself failed (jq or another tool). Tell the orchestrator." >&2; exit 2' ERR
# ERR does not fire for every way a script can die. In particular bash 3.2 (macOS /bin/bash) exits on an
# unset variable under set -u with the status of the previous command, which is usually 0, so a plain
# "exit code is not 0 or 2" check would let it through. So the only exits that count as a pass are the
# ones that go through allow(); any other exit is turned into 2.
allowed=no
allow() { allowed=yes; exit 0; }
trap 'rc=$?; if [ "$allowed" != yes ] && [ "$rc" -ne 2 ]; then echo "BLOCKED by guard-bash: the hook stopped early (status $rc). Tell the orchestrator." >&2; exit 2; fi' EXIT

cmd=$(jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && allow
# A backslash at the end of a line continues the command in a shell. Join the lines the way bash does,
# so `git push origin \<newline>main` is read as one command.
cmd=${cmd//$'\\\n'/}

block() { echo "BLOCKED by guard-bash: $1. See CLAUDE.md rules." >&2; exit 2; }
# has <regex>: true when the command matches. grep exits 1 for "no match" and 2 or more for a real
# failure (bad regex, grep missing); a failure must block, not read as "no match". A here-string is
# used instead of a pipe because with pipefail grep -q can end the pipe early and the status then
# reads as "no match" on a long command.
has() {
  local rc=0
  grep -Eq -- "$1" <<<"$cmd" || rc=$?
  case $rc in
    0) return 0 ;;
    1) return 1 ;;
    *) echo "BLOCKED by guard-bash: grep failed (status $rc). Tell the orchestrator." >&2; exit 2 ;;
  esac
}
branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")

# 1. No pushes to main, no force pushes. A push is any "git ... push" (so git -C dir push and git -c k=v
# push count). Wrappers in front of git (timeout, nice, sudo, env, xargs, find -exec) are caught because
# the match is not anchored to the start of a command. Any mention of main or master, any force form, and
# --all or --mirror (which can move main without naming it) block. So does any push while on main.
if has 'git[[:space:]]([^|;&]*[[:space:]])?push([[:space:]]|$)|git[[:space:]]+push'; then
  # main or master as a whole word: not part of a longer name (docs/main-notes, main.md), but a quote, a
  # backtick or a bracket next to it still counts (a push written inside bash -c "...").
  # The messages say what triggered the block, because the match is on the whole line: an agent that is
  # pushing its own story branch (after chaining a fetch, a merge of origin/main or a `tail -f`) must read
  # "run the push alone", not "push to main is not allowed", or it will think it did something forbidden and loop.
  has '(^|[^[:alnum:]_.-])(main|master)([^[:alnum:]_.-]|$)' && block "this command line has a push and also the word main or master, so it is refused. To push your own story branch, run the push on its own line with nothing else in the command (git push -u origin story/<ID>-<slug>). Pushing to main itself is not allowed"
  has '(--force|--force-with-lease|[[:space:]]-[A-Za-z]*f[A-Za-z]*([[:space:]]|$)|[[:space:]]\+[A-Za-z])' && block "this command line has a push and also a force flag (--force, a -f in any word, or a + before a name), so it is refused. A normal push needs none of them: run the push on its own line (git push -u origin story/<ID>-<slug>). Force pushes are not allowed"
  has '[[:space:]]--(all|mirror)([[:space:]]|$)' && block "push --all and --mirror are not allowed; push your story branch"
  [ "$branch" = "main" ] && block "you are on main; switch to story/<ID>-<slug>"
fi

# 2. No commits on main, no skipping git hooks
if has 'git[[:space:]]([^|;&]*[[:space:]])?commit([[:space:]]|$)' && [ "$branch" = "main" ]; then
  block "commit on main; create story/<ID>-<slug> first"
fi
has '--no-verify|core\.hooksPath' && block "skipping git hooks is not allowed"

# 3. Merges only through scripts/merge-gate.sh
has 'gh[[:space:]]+([^|;&]*[[:space:]])?pr[[:space:]]+merge|pulls/[0-9]+/merge' && block "merge only through scripts/merge-gate.sh (orchestrator)"
if has 'git[[:space:]]([^|;&]*[[:space:]])?(merge|rebase|cherry-pick)([[:space:]]|$)' && [ "$branch" = "main" ]; then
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
# Destructive SQL is blocked when the command can run SQL: a Postgres client, docker exec, ssh, eval, an
# interpreter given inline code (-c, -e), or text piped or fed into a shell. The old version removed
# quoted strings first so prose would not count; that let an apostrophe in a message hide a real command,
# so the text is now searched whole.
runs_sql=no
has '(^|[^[:alnum:]_.-])(psql|pgcli|pg_restore|eval|ssh)([[:space:]]|$)' && runs_sql=yes
has 'docker[[:space:]]+([^|;&]*[[:space:]])?exec[[:space:]]|kubectl[[:space:]]+([^|;&]*[[:space:]])?exec([[:space:]]|$)' && runs_sql=yes
has '(^|[^[:alnum:]_.-])(node|tsx|bun|deno|python3?|perl|ruby|bash|sh|zsh|dash|ksh)[[:space:]]+([^|;&]*[[:space:]])?(-[A-Za-z]*[ceEp]|--eval|--print)([[:space:]]|$)' && runs_sql=yes
has '\|[[:space:]]*(sudo[[:space:]]+)?(bash|sh|zsh|dash|ksh|python3?|node|perl|ruby)([[:space:]]|$)|<<<|(bash|sh|zsh|dash|ksh|python3?|node|perl|ruby)[[:space:]][^|;&]*<<' && runs_sql=yes
if [ "$runs_sql" = yes ] && has '([Dd][Rr][Oo][Pp][[:space:]]+([Dd][Aa][Tt][Aa][Bb][Aa][Ss][Ee]|[Ss][Cc][Hh][Ee][Mm][Aa])|[Tt][Rr][Uu][Nn][Cc][Aa][Tt][Ee][[:space:]])'; then
  block "destructive SQL outside migrations"
fi

allow
