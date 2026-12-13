#!/usr/bin/env bash
# Sub-agent PreToolUse hook (Bash): sub-agents never merge, mark PRs ready, approve, or close,
# never change story issues or the project board (the orchestrator owns the backlog), and never
# switch the branch of the main checkout.
# Reading, editing or linting scripts/board.sh is allowed (devops-engineer maintains it);
# running it is not. A comment on a pull request is allowed, as `gh pr comment <n> --body-file <file>`.
# This hook is wired only into the sub-agents' own frontmatter, never into the orchestrator's session.
#
# Policy (meta/hardening v2, "Option B"): block whenever in doubt. The hook matches the raw command text
# and does not parse shell, so quotes, heredocs, wrappers (timeout, sudo, xargs, find -exec), backticks,
# `bash -c`, `eval` and pipes into a shell cannot hide a command. The price is a false alarm when prose
# that mentions a blocked command sits on the command line, so agents keep prose in files: comment
# and PR bodies with --body-file, commit messages with `git commit -F <file>`. The one place that reads
# quotes is the cut that finds where a `gh api` call ends (see the gh api rules in section 2).
# The hook fails closed: Claude Code only blocks on exit code 2, so a failure inside the hook
# (jq missing, a tool crashing, an unset variable) must end in exit 2, never in a quiet pass.
set -euo pipefail
trap 'echo "BLOCKED by no-merge: the hook itself failed (jq or another tool). Tell the orchestrator." >&2; exit 2' ERR
# bash 3.2 (macOS /bin/bash) exits on an unset variable under set -u with the status of the previous
# command, usually 0, so "exit code is not 0 or 2" would let it through. The only exits that count as a
# pass go through allow(); any other exit is turned into 2.
allowed=no
allow() { allowed=yes; exit 0; }
trap 'rc=$?; if [ "$allowed" != yes ] && [ "$rc" -ne 2 ]; then echo "BLOCKED by no-merge: the hook stopped early (status $rc). Tell the orchestrator." >&2; exit 2; fi' EXIT

input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // empty')
hook_cwd=$(printf '%s' "$input" | jq -r '.cwd // empty')
[ -n "$hook_cwd" ] || hook_cwd=$PWD
[ -n "$cmd" ] || allow
# Join backslash-newline continuations the way bash does, so `gh issue \<newline>close 5` is one command.
cmd=${cmd//$'\\\n'/}

# has <regex>: true when the command matches. grep status 1 is "no match"; 2 or more is a real failure
# and must block. A here-string avoids the pipefail early-exit trap of `printf | grep -q`.
has() {
  local rc=0
  grep -Eq -- "$1" <<<"$cmd" || rc=$?
  case $rc in
    0) return 0 ;;
    1) return 1 ;;
    *) echo "BLOCKED by no-merge: grep failed (status $rc). Tell the orchestrator." >&2; exit 2 ;;
  esac
}
# has_in <text> <regex>: like has, but on a given piece of the command and ignoring case. Used where the
# command is cut into pieces and each `gh api` piece is judged on its own.
has_in() {
  local rc=0
  grep -Eqi -- "$2" <<<"$1" || rc=$?
  case $rc in
    0) return 0 ;;
    1) return 1 ;;
    *) echo "BLOCKED by no-merge: grep failed (status $rc). Tell the orchestrator." >&2; exit 2 ;;
  esac
}
deny() { echo "$1" >&2; exit 2; }
merge_msg="BLOCKED: only the orchestrator merges or marks PRs ready. Report back instead."
board_msg="BLOCKED: only the orchestrator changes issues and the project board. Report back instead."
label_msg="BLOCKED: only the orchestrator changes the labels of a PR (the security label switches on the merge gate's security check). Report back instead."
api_write_msg="BLOCKED: gh api may only read. A write (a method other than GET, a -f or -F field, --input) is the orchestrator's. Put read-only parameters in the URL. Report back instead."
api_query_msg="BLOCKED: write a GraphQL query out in full on the command line, with no \$( ), backtick, \$VAR or file, so the hook can read it. Report back instead."

# "Runs a string as code": bash -c, eval, an interpreter given -c or -e, a pipe into a shell or an
# interpreter, <<<, or a heredoc fed to one. When this is present, a script name hidden in the string
# counts as a command, so it is matched wherever it appears.
strcode='(^|[^[:alnum:]_.-])((((ba|z|da|k)?sh|node|tsx|bun|deno|python3?|perl|ruby)[[:space:]]+([^|;&]*[[:space:]])?(-[A-Za-z]*[ceEp]|--eval|--print))|eval)([[:space:]]|$)|\|[[:space:]]*(sudo[[:space:]]+)?((ba|z|da|k)?sh|python3?|node|perl|ruby)([[:space:]]|$)|<<<|((ba|z|da|k)?sh|python3?|node|perl|ruby|source)[[:space:]][^|;&]*<<'
# Command position (start of a line, or after ; & | ( or $( ), optionally after VAR=value assignments and
# a launcher). Used for merge-gate.sh and board.sh, which agents may legitimately read, lint or edit.
cmdpos='(^|[;&|(]|\$\()[[:space:]]*(([A-Za-z_][A-Za-z0-9_]*=[^[:space:]]*|bash|sh|zsh|env|exec|time|source|command|nohup|xargs|\.)[[:space:]]+)*'

# 1. Merge, ready, close and approve: matched anywhere in the command (no anchor), so a wrapper or
# `bash -c "gh pr close 5"` does not hide them. `gh pr merge` is also blocked for everyone by guard-bash.
# The API form of the merge is matched with any text between "pulls/" and "/merge" that is one word (a literal
# number, $N, ${N}) or holds a command substitution ($(...) or backticks, which may contain spaces), and it
# is not tied to `gh api`, because a variable set earlier on the line or another HTTP client would otherwise
# step round a pattern that wanted digits. Apart from a substitution the text may not cross a space, so a
# `git diff` over two doc paths (docs/pulls/a.md, then docs/x/merge.md) is not a merge. The cost is a false
# alarm for prose that quotes the path: write the verb in angle brackets (pulls/<n>/<merge>) or keep the
# prose in a file.
if has 'gh[[:space:]]+([^|;&]*[[:space:]])?pr[[:space:]]+(merge|ready|close)([^[:alnum:]_-]|$)' \
  || has 'gh[[:space:]]+([^|;&]*[[:space:]])?pr[[:space:]]+review[^|;&]*(--approve|[[:space:]]-a([^[:alnum:]_-]|$))' \
  || has 'pulls/[^[:space:]]*/merge([^[:alnum:]_-]|$)' \
  || has 'pulls/([^[:space:]]*(\$\([^)]*\)|`[^`]*`))+[^[:space:]]*/merge([^[:alnum:]_-]|$)' \
  || has "${cmdpos}[^[:space:];&|()]*merge-gate\\.sh" \
  || { has 'merge-gate\.sh' && has "$strcode"; }; then
  deny "$merge_msg"
fi

# 2. Issues, labels, projects. Matched on the raw command: no quote or heredoc stripping, because an
# apostrophe in prose or a quoted string fed to a shell would otherwise hide a real command.
# A PR comment changes no state, so it is allowed, but only in the one shape that keeps prose off the command
# line: `gh pr comment <n> --body-file <file>` (or -F). An inline body (--body, -b), or no file flag at all
# (an editor, --edit-last, --web), is blocked: in doubt, block.
if has 'gh[[:space:]]+([^|;&]*[[:space:]])?pr[[:space:]]+comment([^[:alnum:]_-]|$)'; then
  if has '(--body([[:space:]=]|$)|[[:space:]]-b)' || ! has '(--body-file|[[:space:]]-F)'; then
    deny "BLOCKED: post a PR comment only as gh pr comment <n> --body-file <file> (write the text to a file first)."
  fi
fi
if has 'gh[[:space:]]+issue[[:space:]]+([^|;&]*[[:space:]])?(create|new|edit|close|reopen|delete|transfer|comment|lock|unlock|pin|unpin|develop)([^[:alnum:]_-]|$)' \
  || has 'gh[[:space:]]+project([^[:alnum:]_-]|$)' \
  || has 'gh[[:space:]]+label[[:space:]]+([^|;&]*[[:space:]])?(create|edit|delete|clone)([^[:alnum:]_-]|$)'; then
  deny "$board_msg"
fi
# Labels on a PR. The merge gate asks for the security verdict and Mohsin's approval only while the PR
# carries the `security` label, so removing it would switch that check off, and "reads or writes personal
# data" is not a path rule that CODEOWNERS could catch instead. Adding a label is blocked too: in doubt,
# block. Editing the title or the body (`gh pr edit --body-file`) stays allowed, because agents fix their
# own scenario tables that way. The same change through the REST route is caught by the gh api rules below.
if has 'gh[[:space:]]+([^|;&]*[[:space:]])?pr[[:space:]]+edit([^[:alnum:]_-]|$)[^|;&]*--(add|remove)-label([[:space:]=]|$)'; then
  deny "$label_msg"
fi
# Running board.sh, by any path: `cd scripts && ./board.sh` and `bash board.sh` count, as the gate script
# does. A word that only ends in board.sh (dashboard.sh) does not. Reading, editing and linting it stay allowed.
if has "${cmdpos}([^[:space:];&|()]*/)?board\\.sh([^[:alnum:]_.-]|\$)" || { has 'board\.sh' && has "$strcode"; }; then
  deny "$board_msg"
fi
# The same changes through the API. Posting a PR comment is `gh pr comment --body-file`; the REST and
# GraphQL routes to a comment are blocked with every other write, because GitHub treats a PR comment
# as an issue comment and the two cannot be told apart.
if has 'gh[[:space:]]+api([[:space:]]|$)'; then
  # Any GraphQL mutation (the keyword can sit on a different line from "gh api"), and a GraphQL query or
  # input read from a file, whose text this hook cannot see.
  [[ "$cmd" == *mutation* ]] && deny "$board_msg"
  has 'graphql' && has '(query|mutation)=@|--input' && deny "$board_msg"
  # A GraphQL query whose text this hook cannot see: read from a command substitution, a backtick or a
  # shell variable (`-f query="$(cat q)"`). It could hold a write, so in doubt block. This also stops a
  # query that uses GraphQL's own $variables; write such a query with the values inline.
  has 'graphql' && has '\$\(|`|\$[A-Za-z_{]' && deny "$api_query_msg"
  # Every other `gh api` call may only read. Each call is judged on its own, so a GraphQL read cannot excuse
  # a REST write chained after it. A call runs from its `gh api` to the next ; & | or newline that is NOT
  # inside quotes (or to the next `gh api`). Quotes matter here: a flag can follow a quoted URL with an
  # ampersand (`"x?a=1&b=2" -X PATCH`) or a --jq filter with a pipe (`'.a | .b' -f k=v`), and cutting inside
  # the quotes (as v3 did, blindly at & and |) lost that flag. Not cutting at all is no better: a harmless
  # `| grep -F x` or `| sort -f` would then count as a -F or -f field of the call, and a GraphQL read piped
  # into a REST write would share one exemption. A redirection such as 2>&1 or &> is not a cut. A quote
  # that is never closed, or an apostrophe in prose, only makes a call longer, so the check stays strict.
  # Not handled (needs intent): double quotes nested inside a $( ) inside double quotes. In a call:
  #  - an explicit PATCH, PUT or DELETE blocks always (GraphQL never needs them): this covers closing a
  #    PR, removing a label (DELETE .../issues/<n>/labels/<name>) and every other state change;
  #  - an explicit POST, a -f/-F/--field/--raw-field field (gh then sends a POST by default) or --input
  #    blocks unless the piece is the GraphQL endpoint, where -f query=... is how a read is sent. This
  #    covers posting a review with event APPROVE and any other REST create.
  # The GraphQL endpoint is recognised by the standalone word "graphql"; stuffing that word into a REST
  # call needs intent, which no raw-text hook can stop (the Option B limit).
  # One awk pass prints one lowercase line per `gh api` call (nothing for other text, so a long script that
  # mentions gh api once stays fast). Any awk failure, including a missing awk, blocks.
  api_cut='
    function emit(s,   ls, tail) {
      gsub(/[\t\n]/, " ", s)
      ls = tolower(s)
      while (match(ls, /gh +api( |$)/)) {
        ls = substr(ls, RSTART)
        tail = substr(ls, 3)
        if (match(tail, /gh +api( |$)/)) { print substr(ls, 1, RSTART + 1); ls = substr(ls, RSTART + 2) }
        else { print ls; ls = "" }
      }
    }
    BEGIN { sq = "\047"; dq = "\042"; q = ""; piece = "" }
    {
      line = $0; n = length(line); ps = 1
      for (i = 1; i <= n; i++) {
        c = substr(line, i, 1)
        if (q == sq) { if (c == sq) q = ""; continue }
        if (c == "\\") { i++; continue }
        if (q == dq) { if (c == dq) q = ""; continue }
        if (c == sq || c == dq) { q = c; continue }
        cut = (c == ";" || c == "|")
        if (c == "&") {
          cut = 1
          if (i > 1 && substr(line, i - 1, 1) ~ /[<>]/) cut = 0
          if (substr(line, i + 1, 1) == ">") cut = 0
        }
        if (cut) { emit(piece substr(line, ps, i - ps)); piece = ""; ps = i + 1 }
      }
      if (q != "") piece = piece substr(line, ps) " "
      else { emit(piece substr(line, ps)); piece = "" }
    }
    END { if (piece != "") emit(piece) }'
  prc=0
  api_pieces=$(awk "$api_cut" <<<"$cmd") || prc=$?
  [ "$prc" -eq 0 ] || deny "BLOCKED by no-merge: awk failed (status $prc). Tell the orchestrator."
  if [ -n "$api_pieces" ]; then
    has_in "$api_pieces" '(-X|--method)[[:space:]=]*(PATCH|PUT|DELETE)([^[:alnum:]_]|$)' && deny "$api_write_msg"
    # The pieces that are not the GraphQL endpoint (grep -v keeps the lines without the standalone word).
    prc=0
    rest_pieces=$(grep -Evi '(^|[[:space:]])graphql([[:space:]]|$)' <<<"$api_pieces") || prc=$?
    [ "$prc" -le 1 ] || deny "BLOCKED by no-merge: grep failed (status $prc). Tell the orchestrator."
    if [ -n "$rest_pieces" ]; then
      has_in "$rest_pieces" '(-X|--method)[[:space:]=]*POST([^[:alnum:]_]|$)|[[:space:]]-[fF]|--(raw-)?field|--input' && deny "$api_write_msg"
    fi
  fi
fi

# 3. Sub-agents never switch the main checkout's branch (a docs-writer once left it on its scratch
# branch, which broke the orchestrator's next command). They work in their own worktree or stay
# on the branch they were given. A linked worktree is never the main checkout.
#
# The command is split into pieces at ; & | ( ) and backticks and every piece is judged by itself, so
# `bash -c "git switch x"`, `eval`, a pipe into a shell and a heredoc body are all seen. Which directory
# the command runs in is decided conservatively: the session directory, plus every `cd`, `pushd` and
# `git -C` target in the text. If any of them is the main checkout the command is judged as running there.
# So a sub-agent that starts in the main checkout cannot switch branches by first cd-ing elsewhere.
dirs=$hook_cwd
sq="'"
extra=$(grep -Eo "(^|[^[:alnum:]_.-])(cd|pushd)[[:space:]]+(\"[^\"]+\"|${sq}[^${sq}]+${sq}|[^[:space:];&|()\`]+)" <<<"$cmd" | sed -E 's/^.*(cd|pushd)[[:space:]]+//' || true)
extra="$extra
$(grep -Eo "git[[:space:]]+-C[[:space:]]+(\"[^\"]+\"|${sq}[^${sq}]+${sq}|[^[:space:];&|()\`]+)" <<<"$cmd" | sed -E 's/^git[[:space:]]+-C[[:space:]]+//' || true)"
force_main=no
# --git-dir or --work-tree can point anywhere, so a branch change that uses them is judged as in the main checkout.
has '--(git-dir|work-tree)' && force_main=yes
while IFS= read -r d; do
  [ -n "$d" ] || continue
  d=${d%\"}; d=${d#\"}; d=${d%\'}; d=${d#\'}
  # A variable or command substitution in the path cannot be resolved here: in doubt, treat as main.
  case "$d" in *'$'*) force_main=yes; continue ;; esac
  d=${d/#\~/$HOME}
  case "$d" in /*) ;; *) d="$hook_cwd/$d" ;; esac
  dirs="$dirs
$d"
done <<<"$extra"

# main_dir: the first of those directories that is the main checkout (its git dir is the common git dir).
main_dir=""
while IFS= read -r d; do
  [ -n "$d" ] || continue
  if [ -d "$d" ] && gitdir=$(git -C "$d" rev-parse --path-format=absolute --git-dir 2>/dev/null) \
     && common=$(git -C "$d" rev-parse --path-format=absolute --git-common-dir 2>/dev/null) \
     && [ "$gitdir" = "$common" ]; then
    main_dir=$d
    break
  fi
done <<<"$dirs"
[ -z "$main_dir" ] && [ "$force_main" = yes ] && main_dir=$hook_cwd

if [ -n "$main_dir" ]; then
  opt='([[:space:]]+-[^[:space:]]+([[:space:]]+[^-[:space:]][^[:space:]]*)?)*'
  sw_re="(^|[^[:alnum:]_.-])git${opt}[[:space:]]+switch([[:space:]]|\$)"
  co_re="(^|[^[:alnum:]_.-])git${opt}[[:space:]]+checkout([[:space:]]|\$)"
  pr_re='(^|[^[:alnum:]_.-])gh[[:space:]]+pr[[:space:]]+checkout([[:space:]]|$)'
  changes=no
  while IFS= read -r seg; do
    [ -n "$seg" ] || continue
    if [[ $seg =~ $sw_re ]] || [[ $seg =~ $pr_re ]]; then
      changes=yes
    elif [[ $seg =~ $co_re ]]; then
      # What follows "checkout". -b, -B, --detach and --orphan change the branch. A "--" token means
      # "restore these files" and leaves the branch alone. Otherwise the first plain word is what is
      # being checked out: "-" (the previous branch), a word with a $ in it (cannot be resolved), or
      # a name that is a branch or a commit changes the branch; a path does not.
      m=${BASH_REMATCH[0]}
      rest=${seg#*"$m"}
      set -f
      # shellcheck disable=SC2086
      set -- $rest
      set +f
      has_dd=no; target=""
      for t in "$@"; do
        t=${t//\"/}; t=${t//\'/}
        case "$t" in
          -b|-B|--detach|--orphan) changes=yes ;;
          --) has_dd=yes ;;
          -) [ -n "$target" ] || target="-" ;;
          -*) ;;
          *) [ -n "$target" ] || target=$t ;;
        esac
      done
      if [ "$changes" = no ] && [ "$has_dd" = no ] && [ -n "$target" ]; then
        case "$target" in
          -|*'$'*) changes=yes ;;
          *)
            if git -C "$main_dir" show-ref --verify --quiet "refs/heads/$target" \
               || git -C "$main_dir" show-ref --verify --quiet "refs/remotes/origin/$target" \
               || git -C "$main_dir" rev-parse --verify --quiet "$target^{commit}" >/dev/null 2>&1; then
              changes=yes
            fi ;;
        esac
      fi
    fi
    [ "$changes" = yes ] && break
  done < <(tr ';&|()`' '\n' <<<"$cmd")
  if [ "$changes" = yes ]; then
    deny "BLOCKED: do not change the branch of the main checkout. Work in your own worktree, or stay on your branch. Report back instead."
  fi
fi
allow
