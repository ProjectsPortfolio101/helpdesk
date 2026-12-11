#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Bash): sub-agents never merge, mark PRs ready, approve, or close,
# and never change story issues or the project board (the orchestrator owns the backlog).
# Reading, editing or linting scripts/board.sh is allowed (devops-engineer maintains it);
# running it is not. Comments on pull requests are allowed (reviewers post their verdicts that way).
# This hook is wired only into the sub-agents' own frontmatter, never into the orchestrator's session.
set -euo pipefail
input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')
hook_cwd=$(printf '%s' "$input" | jq -r '.cwd // empty')
[ -n "$hook_cwd" ] || hook_cwd=$PWD
[ -n "$cmd" ] || exit 0
# Merge, ready, close and approve commands only match in command position (start of a line, or
# after ; & | ( or $( ), optionally after VAR=value assignments and a launcher), so text that only
# mentions them inside a comment, PR body or commit message does not trip the guard.
cmdpos='(^|[;&|(]|\$\()[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|bash|sh|zsh|env|exec|time|source|command|nohup|xargs|\.)[[:space:]]+)*'
if printf '%s' "$cmd" | grep -Eq "${cmdpos}[^[:space:];&|()]*merge-gate\.sh" \
  || printf '%s' "$cmd" | grep -Eq "${cmdpos}gh[[:space:]]+pr[[:space:]]+(merge|ready|close)([[:space:]]|$)" \
  || printf '%s' "$cmd" | grep -Eq "${cmdpos}gh[[:space:]]+pr[[:space:]]+review[^|;&]*--approve" \
  || printf '%s' "$cmd" | grep -Eq "${cmdpos}gh[[:space:]]+api[^|;&]*pulls/[0-9]+/merge"; then
  echo "BLOCKED: only the orchestrator merges or marks PRs ready. Report back instead." >&2
  exit 2
fi
board_msg="BLOCKED: only the orchestrator changes issues and the project board. Report back instead."

# The patterns below look for gh commands that change issues, labels or the board. They are matched
# against the command with heredoc bodies and quoted strings removed, so a PR comment that merely
# talks about "gh issue edit" (a verdict comment reviewing this very hook, say) is not blocked.
# Exception: when the command runs a string as code (bash -c, eval), quotes are kept, because the
# quoted text is then the command.
uq=$(printf '%s' "$cmd" | perl -0pe 's/(<<-?[ \t]*([\x27"]?)(\w+)\2[^\n]*\n)(?:.*?\n)?[ \t]*\3[ \t]*(?=\n|$)/$1/gs; s/\x27[^\x27]*\x27//g; s/"(?:[^"\\]|\\.)*"//g')
scan=$uq
if printf '%s' "$uq" | grep -Eq '(^|[^[:alnum:]_.-])((ba|z|da|k)?sh[[:space:]]+(-[a-z]+[[:space:]]+)*-[a-z]*c|eval)([[:space:]]|$)'; then
  scan=$cmd
fi
# gh CLI commands that change issues, labels or projects. "gh pr ..." is not listed: PR comments are allowed.
if printf '%s' "$scan" | grep -Eq 'gh[[:space:]]+(issue[[:space:]]+(create|edit|close|reopen|delete|transfer|comment|lock|pin)|project[[:space:]]|label[[:space:]]+(create|edit|delete))'; then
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
# and REST writes to issues, labels or milestones. Only runs when "gh api" is itself a command, not
# when the words appear inside a quoted comment body. Posting a comment (GraphQL addComment, or REST
# POST .../issues/<n>/comments) is allowed: GitHub treats a PR comment as an issue comment, so the two
# cannot be told apart, and a comment changes no state. Editing or deleting a comment stays blocked.
if printf '%s' "$scan" | grep -Eq 'gh[[:space:]]+api([[:space:]]|$)'; then
  if printf '%s' "$cmd" | grep -Eq 'gh[[:space:]]+api[^|;&]*mutation[^|;&]*(IssueField|ProjectV2|updateIssue|closeIssue|reopenIssue|LabelsToLabelable|LabelsFromLabelable)'; then
    echo "$board_msg" >&2
    exit 2
  fi
  # Take the allowed comment URL out of the command before looking for REST writes to /issues.
  rest=$(printf '%s' "$cmd" | perl -pe 's#/issues/[0-9]+/comments(?=[\s\x27"]|$)#/ALLOWED-PR-COMMENT#g')
  if printf '%s' "$rest" | grep -Eq 'gh[[:space:]]+api[^|;&]*(-X|--method)[[:space:]]*(POST|PATCH|PUT|DELETE)[^|;&]*/(issues|labels|milestones)\b' \
    || printf '%s' "$rest" | grep -Eq 'gh[[:space:]]+api[^|;&]*/(issues|labels|milestones)\b[^|;&]*(-X|--method)[[:space:]]*(POST|PATCH|PUT|DELETE)'; then
    echo "$board_msg" >&2
    exit 2
  fi
fi

# Sub-agents never switch the main checkout's branch (a docs-writer once left it on its scratch
# branch, which broke the orchestrator's next command). They work in their own worktree or stay
# on the branch they were given. Judged by the directory the command runs in: the session cwd,
# or the last "cd <dir>" / "git -C <dir>" in the command. A linked worktree is never the main checkout.
dir=$hook_cwd
cd_arg=$(printf '%s' "$uq" | grep -Eo '(^|[;&|(][[:space:]]*)cd[[:space:]]+[^[:space:];&|()]+' | tail -1 | sed -E 's/^.*cd[[:space:]]+//' || true)
if [ -z "$cd_arg" ]; then
  cd_arg=$(printf '%s' "$cmd" | grep -Eo '(^|[;&|(][[:space:]]*)cd[[:space:]]+("[^"]+"|\x27[^\x27]+\x27)' | tail -1 | sed -E 's/^.*cd[[:space:]]+//; s/^["\x27]//; s/["\x27]$//' || true)
fi
git_c=$(printf '%s' "$cmd" | grep -Eo 'git[[:space:]]+-C[[:space:]]+[^[:space:];&|()]+' | tail -1 | sed -E 's/^git[[:space:]]+-C[[:space:]]+//' || true)
for d in "$cd_arg" "$git_c"; do
  [ -n "$d" ] || continue
  d=${d/#\~/$HOME}; d=${d%\"}; d=${d#\"}; d=${d%\'}; d=${d#\'}
  case "$d" in /*) dir=$d ;; *) dir="$dir/$d" ;; esac
done
if printf '%s' "$uq" | grep -Eq '(^|[;&|(][[:space:]]*)(git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+(switch|checkout))([[:space:]]|$)'; then
  if [ -d "$dir" ] && gitdir=$(git -C "$dir" rev-parse --path-format=absolute --git-dir 2>/dev/null) \
     && common=$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) \
     && [ "$gitdir" = "$common" ]; then
    # In the main checkout. Only commands that change the checked-out branch are refused:
    # switch (any form), checkout -b/-B/--detach, and checkout <name> where <name> is a branch or ref.
    changes=no
    if printf '%s' "$uq" | grep -Eq 'git([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*[[:space:]]+switch([[:space:]]|$)'; then
      changes=yes
    elif printf '%s' "$uq" | grep -Eq 'checkout[[:space:]]+(-[bB]|--detach|--orphan)([[:space:]]|$)'; then
      changes=yes
    elif ! printf '%s' "$uq" | grep -Eq 'checkout[^|;&]*[[:space:]]--([[:space:]]|$)'; then
      target=$(printf '%s' "$cmd" | grep -Eo 'checkout([[:space:]]+[^[:space:];&|]+)+' | head -1 | awk '{for(i=2;i<=NF;i++) if ($i !~ /^-/) {print $i; exit}}' | tr -d "\"'" || true)
      if [ -n "$target" ] && { git -C "$dir" show-ref --verify --quiet "refs/heads/$target" \
         || git -C "$dir" show-ref --verify --quiet "refs/remotes/origin/$target" \
         || git -C "$dir" rev-parse --verify --quiet "$target^{commit}" >/dev/null 2>&1; }; then
        changes=yes
      fi
    fi
    if [ "$changes" = yes ]; then
      echo "BLOCKED: do not change the branch of the main checkout. Work in your own worktree, or stay on your branch. Report back instead." >&2
      exit 2
    fi
  fi
fi
exit 0
