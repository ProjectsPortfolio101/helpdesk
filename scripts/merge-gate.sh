#!/usr/bin/env bash
# The only way a story PR reaches main. Run by the orchestrator: scripts/merge-gate.sh <pr-number>
# Merges (squash) only when every check below passes. Branch protection on GitHub enforces the
# same rules server-side, so this script is a convenience and a second line, not the only line.
# Accepted head branches: story/<ID>-<slug>, design/<ID>-<slug>, adr/<ID>-<slug>.
# meta/hardening v2: changes 1 to 3 of the first version are kept; v2 adds the plain BLOCKED message
# and makes the verdict-commit match stricter (code-review finding 6 and the SHA nits on PR 230).
#
# Restricted-bot mode (meta/merge-gate-restricted-mode, v5). Since 11 Dec 2026 GitHub hides what the agents'
# bot account creates, so every PR is opened from the owner's account, and GitHub never lets a PR's author
# approve it. The two things the gate used to read from GitHub's review box (the code-owner review, and the
# owner's approval of a security PR) can therefore never exist on such a PR. The mode applies only when the
# PR's author login equals OWNER_LOGIN. Everything marked "restricted" below runs only then; a PR by anyone
# else is judged exactly as the version on main before this change (a differential self-test proves it).
#
# In restricted mode the gate merges with the admin override, which takes the merge past every rule GitHub
# would otherwise enforce. So the gate itself must be the control, and it is strict:
#  - OWNER_LOGIN must be the pinned owner, the shell must be signed in as that owner, with admin permission.
#  - The merge is refused outright when the PR changes CODEOWNERS, this gate or .claude/ (merge those by hand
#    on GitHub). A PR touching any other CODEOWNERS path needs the security label, the security verdict and G2.
#  - Verdicts and G2 count only from comments by the owner that were never edited, and name the head commit
#    in full (40 characters). The branch must not be behind main, every check the main ruleset requires must
#    be SUCCESS (a SKIPPED required check stops the merge), and no review conversation may be unresolved.
#  - G2 is Mohsin at an interactive terminal typing the first 12 characters of the head commit. No flag,
#    variable or piped input replaces it. The gate then posts "g2:approve <head>" from his account as the
#    record. A later owner comment mentioning g2: that is not exactly that line (a reject, a hold, a quote)
#    stops the merge. A relayed agent comment can never approve anything, because the terminal is required.
# v5.2.1 adds one rule that applies to every PR, in both modes: the owner's latest CHANGES_REQUESTED review
# stops the merge unless a later APPROVED or DISMISSED review of his follows it (see "v5.2.1" below).
# Remove the mode when the bot account is reinstated: delete the lines marked "restricted".
#
# v5.1 adds two refusals that apply to every PR, in both modes (v5.2 narrows the first, see VERDICT_AUTHORS_OPEN):
#  - Verdicts count only from the logins in VERDICT_AUTHORS below. The repository is public, so anyone can
#    comment; a comment by any other login is ignored entirely (it neither approves nor blocks, and it can
#    never become the "latest" verdict for a role).
#  - A PR from a fork (isCrossRepository true) is refused first, before any other check, because the head
#    branch name alone proves nothing about where the code came from.
set -euo pipefail
pr=${1:?usage: scripts/merge-gate.sh <pr-number>}
OWNER_LOGIN=${OWNER_LOGIN:?set OWNER_LOGIN to the repo owner GitHub login}
# restricted: the one login the mode accepts. Pinned in the file, not read from the environment, so a
# changed OWNER_LOGIN cannot switch the mode on for another account.
PINNED_OWNER=mhussain101
# The only GitHub logins whose comments can be a code-review, qa or security verdict. Compared exactly,
# case included (gh reports a login in its canonical case, and a near miss such as a different case or a
# suffix is a different name to this gate: it fails closed). Why each is here:
#   portfolio101-bot  the agents' own account, which posts the verdicts while it is allowed to comment.
#   mhussain101       the owner: his comments count only in restricted mode (v5.2, see below).
# Restricted mode narrows this further to the owner's unedited comments. Edit this list only by hand, here.
# Authors are matched by LOGIN, and a login can change hands: if an account is renamed or deleted, its old
# name becomes free for anyone to register, and that stranger's comments would then count. So remove the login
# from these lists BEFORE renaming or deleting the account. Pinning authors by GitHub's immutable account ID
# (GraphQL databaseId) instead of the login is the later, stronger step; this file does not do it yet.
VERDICT_AUTHORS=(portfolio101-bot mhussain101)
# v5.2: outside restricted mode (a PR the owner did not open) only the agents' account may post a verdict.
# The owner's login is accepted in restricted mode alone, where the gate narrows it to his unedited comments.
VERDICT_AUTHORS_OPEN=(portfolio101-bot)
fail() { echo "MERGE GATE: NO: $1" >&2; exit 1; }

json=$(gh pr view "$pr" --json number,title,body,baseRefName,headRefName,headRefOid,isDraft,isCrossRepository,labels,reviews,reviewDecision,comments,statusCheckRollup,mergeable,mergeStateStatus,author)
j() { printf '%s' "$json" | jq -r "$1"; }

# A PR from a fork is refused before anything else can pass. Only an explicit false is accepted: a missing or
# odd value means the gate cannot tell where the code comes from, and it will not guess.
case "$(j '.isCrossRepository | if . == false then "no" elif . == true then "yes" else "unknown" end')" in
  no) ;;
  yes) fail "PR #$pr comes from a fork (another repository). The gate merges only branches pushed to this repository" ;;
  *) fail "GitHub did not say whether PR #$pr comes from a fork, and the gate will not guess" ;;
esac

# restricted: on only for a PR the owner opened (exact login match; no author means off).
restricted=no
tmpd=""
if [ "$(j '.author.login // ""')" = "$OWNER_LOGIN" ]; then
  restricted=yes
  tmpd=$(mktemp -d "${TMPDIR:-/tmp}/merge-gate.XXXXXX")
  trap 'rm -rf "$tmpd"' EXIT
  [[ "$pr" =~ ^[0-9]+$ ]] || fail "the PR number must be digits only (got '$pr')"
  [ "$OWNER_LOGIN" = "$PINNED_OWNER" ] || fail "PR #$pr was opened by '$OWNER_LOGIN', but restricted mode is pinned to $PINNED_OWNER, so the gate refuses. Set OWNER_LOGIN=$PINNED_OWNER"
  # The gate then merges with the admin override and posts G2 from this account, so it must be the owner running it.
  me=$(gh api user --jq .login 2>/dev/null) || fail "PR #$pr was opened by $OWNER_LOGIN, and the gate could not read which GitHub account is running it. Sign in as $OWNER_LOGIN and run it again"
  [ "$me" = "$OWNER_LOGIN" ] || fail "PR #$pr was opened by $OWNER_LOGIN, so only $OWNER_LOGIN can merge it through the gate, and this shell is signed in as '$me'. Sign in as $OWNER_LOGIN and run it again"
  perm_json=$(gh api "repos/{owner}/{repo}/collaborators/$me/permission") || fail "could not read $me's permission on this repository, and the admin override needs admin"
  [ "$(printf '%s' "$perm_json" | jq -r '.permission // ""')" = "admin" ] || fail "$me does not have admin permission on this repository"
  echo "MERGE GATE: restricted-bot mode is on for #$pr: it was opened by $OWNER_LOGIN, whose own approval GitHub cannot count. The merge uses the admin override, so every check below is strict, and G2 is you at this terminal."
fi

# The accepted verdict logins depend on the mode (v5.2): both in restricted mode (which then narrows to the
# owner's unedited comments, further down), only the agents' account otherwise.
if [ "$restricted" = yes ]; then
  VERDICT_AUTHORS_JSON=$(printf '%s\n' "${VERDICT_AUTHORS[@]}" | jq -R . | jq -sc .)
else
  VERDICT_AUTHORS_JSON=$(printf '%s\n' "${VERDICT_AUTHORS_OPEN[@]}" | jq -R . | jq -sc .)
fi

[ "$(j .baseRefName)" = "main" ] || fail "base branch must be main"
[[ "$(j .headRefName)" =~ ^(story|design|adr)/[A-Z]+-[0-9]+[a-z]?- ]] || fail "head branch must be story/<ID>-<slug>, design/<ID>-<slug> or adr/<ID>-<slug>"
id=$(j .headRefName | sed -E 's#^(story|design|adr)/([A-Z]+-[0-9]+[a-z]?)-.*#\2#')
[[ "$(j .title)" == "$id:"* ]] || fail "title must start with '$id:'"
[ "$(j .isDraft)" = "false" ] || fail "PR is still a draft"
[ "$(j .mergeable)" = "MERGEABLE" ] || fail "PR is not mergeable (conflicts or blocked)"

# GitHub's own blockers. Branch protection and CODEOWNERS can refuse a merge that every check below
# would accept (PR #220: .env.example needed Mohsin's code-owner review). Read them first.
# reviewDecision is REVIEW_REQUIRED while a required review (including a code owner's) is missing,
# but GitHub often leaves it empty and reports only mergeStateStatus BLOCKED (seen live on PR 230),
# so the BLOCKED message below says what that most likely means.
decision=$(j '.reviewDecision // ""')
case "$decision" in
  REVIEW_REQUIRED) [ "$restricted" = yes ] || fail "waiting for Mohsin's code-owner approval on GitHub" ;;  # restricted: the missing review is the owner's own
  CHANGES_REQUESTED) fail "a reviewer has requested changes on GitHub" ;;
esac
# v5.2.1: the owner's "Request changes" stops the merge in both modes, whatever reviewDecision says. GitHub fills
# reviewDecision only when the ruleset requires approving reviews, and the main ruleset requires 0, so the case
# above can stay silent while the owner has blocked the PR. Read the owner's own latest review that changes the
# standing: CHANGES_REQUESTED, APPROVED or DISMISSED. COMMENTED and PENDING are skipped, because on GitHub a
# comment-only review does not lift a "Request changes". Another login's review is not read here at all.
owner_review=$(printf '%s' "$json" | jq -r --arg o "$OWNER_LOGIN" '[.reviews[]? | select((.author.login // "") == $o) | select(.state == "CHANGES_REQUESTED" or .state == "APPROVED" or .state == "DISMISSED")] | last | .state // ""') || fail "could not read the owner's reviews on #$pr"
[ "$owner_review" != "CHANGES_REQUESTED" ] || fail "$OWNER_LOGIN has requested changes on #$pr, and no later review of his approves or dismisses that. Resolve it on GitHub first"
case "$(j '.mergeStateStatus // ""')" in
  CLEAN|HAS_HOOKS) ;;
  BLOCKED)
    # restricted: BLOCKED is the owner's missing review. The checks below still read CI, the required
    # checks, the verdicts and G2 themselves, because the admin override takes the merge past anything GitHub
    # is blocking on.
    if [ "$restricted" = no ]; then
      if [ -z "$decision" ]; then
        fail "GitHub is blocking the merge and gives no review decision. Most likely it is waiting for Mohsin's code-owner approval on GitHub, or a required check has not passed. Read the merge box on the PR"
      fi
      fail "GitHub reports the PR as BLOCKED (a required review or check is missing)"
    fi ;;
  BEHIND) fail "the branch is behind main; update it first" ;;
  *) fail "GitHub merge state is '$(j '.mergeStateStatus // ""')', not CLEAN" ;;
esac

if [ "$restricted" = yes ]; then
  # restricted: GitHub may report a branch that is behind main as BLOCKED (not BEHIND), which the case above
  # accepts in this mode. Ask for the real distance instead.
  early_head=$(j .headRefOid)
  [[ "$early_head" =~ ^[0-9a-f]{40}$ ]] || fail "GitHub did not return the PR's head commit (got '$early_head')"
  cmp_json=$(gh api "repos/{owner}/{repo}/compare/main...$early_head") || fail "could not compare the PR with main, so the gate cannot tell whether it is behind"
  behind_by=$(printf '%s' "$cmp_json" | jq -r '.behind_by // "unknown"') || fail "could not understand GitHub's comparison of the PR with main"
  [[ "$behind_by" =~ ^[0-9]+$ ]] || fail "GitHub did not say how far behind main the PR is (got '$behind_by')"
  [ "$behind_by" = "0" ] || fail "the branch is behind main by $behind_by commit(s); update it first"
fi

# Story issue: the body must close the story's open issue, so the board moves it to Done
issue=$(j .body | grep -Eio '(close[sd]?|fix(e[sd])?|resolve[sd]?)[[:space:]]+#[0-9]+' | head -1 | grep -Eo '[0-9]+' || true)
[ -n "$issue" ] || fail "PR body has no 'Closes #<issue>' for the story issue"
ijson=$(gh issue view "$issue" --json state,title) || fail "issue #$issue not found"
[ "$(printf '%s' "$ijson" | jq -r .state)" = "OPEN" ] || fail "issue #$issue is not open"
[[ "$(printf '%s' "$ijson" | jq -r .title)" == "$id:"* ]] || fail "issue #$issue title does not start with '$id:'"

# CI: every check completed successfully
bad=$(j '[.statusCheckRollup[] | select((.conclusion // .state) != "SUCCESS" and (.conclusion // .state) != "SKIPPED" and (.conclusion // .state) != "NEUTRAL")] | length')
[ "$bad" = "0" ] || fail "$bad CI check(s) not green"
[ "$(j '.statusCheckRollup | length')" != "0" ] || fail "no CI checks ran"

if [ "$restricted" = yes ]; then
  # restricted: the admin override ignores a required check that has not run, and the check above cannot see a
  # check that never registered. So read the required names from the ruleset on main and demand each one, by
  # name, as SUCCESS (SKIPPED, NEUTRAL, still running or missing all stop the merge). Only a CheckRun entry can
  # satisfy a required name: a commit status (StatusContext) that merely carries the same name does not (G-L4).
  # Fails closed when the
  # ruleset cannot be read or names nothing. A check name that appears twice must be SUCCESS every time.
  rules_json=$(gh api "repos/{owner}/{repo}/rules/branches/main") || fail "could not read the rules for main from GitHub, so the gate does not know which checks are required"
  required=$(printf '%s' "$rules_json" | jq -r '[.[] | select(.type == "required_status_checks") | .parameters.required_status_checks[]? | .context] | unique | .[]') || fail "could not understand the rules GitHub returned for main"
  # Classic branch protection is not part of the ruleset answer. Add its required checks when it has any. GitHub
  # answers HTTP 404 when main has none ("not found" means none); any other failure, or an answer that is not
  # what was expected, stops the gate, because a silent failure here would drop required names (G-L2).
  classic=""
  if classic_json=$(gh api "repos/{owner}/{repo}/branches/main/protection/required_status_checks" 2>"$tmpd/classic.err"); then
    classic=$(printf '%s' "$classic_json" | jq -r '[(.contexts // [])[], ((.checks // [])[] | .context)] | .[]') || fail "could not understand the classic branch protection GitHub returned for main"
  elif grep -q 'HTTP 404' "$tmpd/classic.err"; then
    classic=""
  else
    fail "could not read the classic branch protection for main (and it is not simply absent): $(LC_ALL=C tr -d '\000-\037\177' < "$tmpd/classic.err" | cut -c1-160)"
  fi
  required=$(printf '%s\n%s\n' "$required" "$classic" | sed '/^$/d' | sort -u)
  [ -n "$required" ] || fail "the rules for main name no required status checks, so the gate cannot tell which checks must pass"
  while IFS= read -r req_name; do
    req_state=$(printf '%s' "$json" | jq -r --arg n "$req_name" '
      [.statusCheckRollup[] | select(.__typename == "CheckRun" and .name == $n)
        | (if (.conclusion // "") != "" then .conclusion elif (.state // "") != "" then .state else (.status // "UNKNOWN") end)]
      | if length == 0 then "MISSING" elif all(. == "SUCCESS") then "SUCCESS" else (map(select(. != "SUCCESS")) | .[0]) end') || fail "could not read the check results"
    case "$req_state" in
      SUCCESS) ;;
      MISSING) fail "required check '$req_name' has not reported on this commit" ;;
      *) fail "required check '$req_name' is $req_state, not SUCCESS" ;;
    esac
  done <<<"$required"

  # restricted: the admin override also drops the code-owner review on EVERY path, so read the changed files
  # (renames count under both names) and match them against CODEOWNERS as it is on main, never as the PR has it.
  want_files=$(gh pr view "$pr" --json changedFiles | jq -r '.changedFiles // "unknown"') || fail "could not read how many files the PR changes"
  [[ "$want_files" =~ ^[0-9]+$ ]] || fail "GitHub did not say how many files the PR changes, so the gate cannot read them all"
  files_raw=$(gh api --paginate "repos/{owner}/{repo}/pulls/$pr/files?per_page=100") || fail "could not read the PR's changed files"
  got_files=$(printf '%s' "$files_raw" | jq -s '[.[][]] | length') || fail "could not understand the PR's changed-file list"
  [ "$got_files" = "$want_files" ] && [ "$got_files" -gt 0 ] && [ "$got_files" -lt 3000 ] || fail "read $got_files changed file(s) but GitHub says $want_files (or too many to list); the gate will not guess"
  printf '%s' "$files_raw" | jq -r '.[] | .filename, (.previous_filename // empty)' > "$tmpd/files.txt" || fail "could not understand the PR's changed-file list"
  # The list above is only meaningful for the commit that was checked: read the head again now, and stop if a
  # push moved it in the meantime (G-L3). --match-head-commit at the merge is the last line, this is the early one.
  head_again=$(gh pr view "$pr" --json headRefOid | jq -r '.headRefOid // ""') || fail "could not re-read the PR's head commit after listing its files"
  [ "$head_again" = "$early_head" ] || fail "the PR's head moved while the gate was reading its files (was ${early_head:0:12}, now '${head_again:0:12}'); run the gate again"
  # Never through this gate: CODEOWNERS, this script, .worktreeinclude, and everything under .claude/.
  printf '%s\n' '^\.github/CODEOWNERS$' '^scripts/merge-gate\.sh$' '^\.claude(/|$)' '^\.worktreeinclude$' > "$tmpd/never.rx"
  # grep answers 0 (match), 1 (no match) or 2 and above (an error). Only 0 and 1 are answers (G-L1).
  grc=0; grep -Eq -f "$tmpd/never.rx" "$tmpd/files.txt" || grc=$?
  [ "$grc" -le 1 ] || fail "grep failed (exit $grc) while checking the changed files against the never-through-the-gate list; the gate will not guess"
  if [ "$grc" = 0 ]; then
    never_file=$(grep -E -m1 -f "$tmpd/never.rx" "$tmpd/files.txt") || fail "could not name the file that never goes through the gate"
    fail "this PR changes $never_file, which never goes through the gate: Mohsin merges changes to CODEOWNERS, the gate and .claude/ by hand on GitHub"
  fi
  owners_text=$(gh api -H "Accept: application/vnd.github.raw" "repos/{owner}/{repo}/contents/.github/CODEOWNERS?ref=main") || fail "could not read CODEOWNERS on main, so the gate cannot tell which files need Mohsin"
  # One extended regex per CODEOWNERS pattern that names an owner. A path that matches ANY line counts as
  # owned (a superset of what GitHub applies, because the last matching line wins there): over-asking is safe.
  printf '%s\n' "$owners_text" | awk '
    function ere(p,   i, c, o, n) {
      o = ""; n = length(p)
      for (i = 1; i <= n; i++) {
        c = substr(p, i, 1)
        if (c == "*") {
          if (substr(p, i + 1, 1) == "*") {
            if (substr(p, i + 2, 1) == "/") { o = o "(.*/)?"; i += 2 } else { o = o ".*"; i += 1 }
          } else o = o "[^/]*"
        } else if (c == "?") o = o "[^/]"
        else if (index(".^$+(){}|[]\\", c) > 0) o = o "\\" c
        else o = o c
      }
      return o
    }
    {
      line = $0
      sub(/\r$/, "", line)
      sub(/^[ \t]+/, "", line)
      sub(/(^|[ \t])#.*$/, "", line)
      n = split(line, f, /[ \t]+/)
      if (n < 2 || f[1] == "" || substr(f[1], 1, 1) == "!") next
      p = f[1]; dir = 0; anch = 0
      if (substr(p, length(p), 1) == "/") { dir = 1; p = substr(p, 1, length(p) - 1) }
      if (substr(p, 1, 1) == "/") { anch = 1; p = substr(p, 2) } else if (index(p, "/") > 0) anch = 1
      if (p == "") { print "^"; next }
      print (anch ? "^" : "^(.*/)?") ere(p) (dir ? "/.*$" : "(/.*)?$")
    }' > "$tmpd/owned.rx"
  [ -s "$tmpd/owned.rx" ] || fail "CODEOWNERS on main has no usable patterns, so the gate cannot tell which files need Mohsin"
  owned_file=""
  grc=0; grep -Eq -f "$tmpd/owned.rx" "$tmpd/files.txt" || grc=$?
  [ "$grc" -le 1 ] || fail "grep failed (exit $grc) while matching the changed files against CODEOWNERS; the gate will not guess"
  if [ "$grc" = 0 ]; then owned_file=$(grep -E -m1 -f "$tmpd/owned.rx" "$tmpd/files.txt") || fail "could not name the CODEOWNERS file the PR changes"; fi
  if [ -n "$owned_file" ] && ! printf '%s' "$json" | jq -e 'any(.labels[]; .name == "security")' >/dev/null; then
    fail "this PR changes $owned_file, which CODEOWNERS reserves for Mohsin, so it needs the 'security' label, the security-reviewer's verdict and G2 (the admin override would otherwise skip his review)"
  fi

  # restricted: gh must report whether a comment was edited, or every comment would silently be ignored.
  printf '%s' "$json" | jq -e '[.comments[] | has("includesCreatedEdit")] | all' >/dev/null || fail "gh did not report includesCreatedEdit on the comments, so edited comments cannot be told apart; update gh"
fi

# Scenario-to-test table must be filled
j .body | grep -q '| Scenario' || fail "PR body has no scenario-to-test table"
if j .body | grep -Eq 'TODO|TBD'; then fail "PR body still has TODO/TBD"; fi

# Agent verdicts: the latest comment carrying a marker for the role must say approve AND name the
# PR's current head commit (full SHA, or a prefix of 7 or more hex characters). A verdict for an
# older commit reviewed code that is no longer the PR.
head=$(j .headRefOid)
# The comparison below is only meaningful against a real 40-character commit id, so refuse anything else
# (an empty or "null" value would otherwise turn every later test into a guess).
[[ "$head" =~ ^[0-9a-f]{40}$ ]] || fail "GitHub did not return the PR's head commit (got '$head')"
# restricted: only the owner's own comments that were never edited count (all agent comments are posted from
# the owner's account while the bot is hidden, and anyone can comment on a public repository), and the commit
# must be named in full: a 7-character prefix can be ground in minutes.
sha_min=7
[ "$restricted" = no ] || sha_min=40
verdict_body() { # latest comment by a VERDICT_AUTHORS login containing a verdict marker for role $1
  # The author filter sits in the same expression as the "last" pick, so a comment by anyone else is never
  # a candidate: it cannot approve, cannot block, and cannot become the latest comment for the role.
  printf '%s' "$json" | jq -r --arg r "$1" --arg o "$OWNER_LOGIN" --arg strict "$restricted" --argjson allow "$VERDICT_AUTHORS_JSON" '[.comments[] | select((.author.login // "") as $l | any($allow[]; . == $l)) | select($strict != "yes" or (.author.login == $o and .includesCreatedEdit == false)) | .body | select(test("verdict:" + $r + ":[a-z]+"))] | last // ""'
}
verdict() { # latest marker state for role $1 ("" when none)
  verdict_body "$1" | grep -Eo "verdict:$1:[a-z]+" | tail -1 | cut -d: -f3 || true
}
# A commit id counts only when it stands alone as a word of 7 to 40 hex characters. Words glued to other
# characters (x1234567, 0x1234567, a 64-character hash), and anything written with a leading # (a colour
# such as #047857a, or an issue number), are never read as a commit. The head matches only when the
# word is a prefix of it (restricted: the whole of it), so an unrelated hex string cannot satisfy the check.
verdict_sha() { # commit named in the latest verdict comment for role $1: "ok" when it is the head, else what was named
  verdict_body "$1" | jq -Rrs --arg head "$head" --argjson min "$sha_min" '
    [scan("(?<![#\\w])[0-9a-fA-F]{7,40}\\b") | ascii_downcase] as $t
    | if any($t[]; . as $x | ($x | length) >= $min and ($head | startswith($x))) then "ok"
      else (([$t[] | select(test("[0-9]"))] + $t)[0] // "none") end'
}
check_verdict() { # role, failure message when not approved
  [ "$(verdict "$1")" = "approve" ] || fail "$2"
  local named; named=$(verdict_sha "$1")
  if [ "$restricted" = yes ]; then
    [ "$named" = "ok" ] || fail "$1 verdict is for $named, but the head is $head (the full 40 characters are required)"
  else
    [ "$named" = "ok" ] || fail "$1 verdict is for $named, head is ${head:0:7}"
  fi
}
check_verdict code-review "code-reviewer has not approved"
check_verdict qa "test-engineer (QA) has not approved"

# Security PRs: security-reviewer plus Mohsin (gate G2)
needs_confirm=no
g2_recorded=no
if j '.labels[].name' | grep -qx security; then
  check_verdict security "security-reviewer has not approved"
  if [ "$restricted" = yes ]; then
    # restricted: G2 is Mohsin at the terminal (confirmed just before the merge, below). The owner's comments
    # can only take it away: the latest one of his that mentions g2: (any case, spaces allowed) decides, and
    # it must be an unedited, exact "g2:approve <head>" line, else the merge stops. An exact line for an OLDER
    # head is just superseded: the terminal confirmation records the new one. Nothing else (a relayed review, a
    # quote, a code block, a short SHA) ever counts, and nothing here replaces the terminal.
    needs_confirm=yes
    g2_last=$(printf '%s' "$json" | jq -c --arg o "$OWNER_LOGIN" '[.comments[] | select(.author.login == $o) | select(.body | test("g2\\s*:"; "i"))] | last // null') || fail "could not read the PR's comments for G2"
    if [ "$g2_last" != "null" ]; then
      g2_word=$(printf '%s' "$g2_last" | jq -r '.body | capture("(?i)g2\\s*:\\s*(?<w>[a-z]*)") | .w | if . == "" then "nothing" else . end') || fail "could not read Mohsin's latest G2 comment"
      [ "$(printf '%s' "$g2_last" | jq -r 'if .includesCreatedEdit == false then "no" else "yes" end')" = "no" ] || fail "Mohsin's latest G2 comment was edited after it was posted, and edited comments never count: delete it, and the gate will record a new one at the terminal"
      g2_text=$(printf '%s' "$g2_last" | jq -r '.body | gsub("\\A\\s+"; "") | gsub("\\s+\\z"; "")') || fail "could not read Mohsin's latest G2 comment"
      if [ "$(printf '%s' "$g2_text" | jq -Rrs 'test("\\Ag2:approve [0-9a-f]{40}\\z")')" = "true" ]; then
        [ "${g2_text#g2:approve }" != "$head" ] || g2_recorded=yes
      else
        fail "Mohsin's latest G2 comment says '$g2_word', which is not an exact 'g2:approve <40-character head commit>' line: delete it, or comment exactly that"
      fi
    fi
  else
    approved=$(printf '%s' "$json" | jq -r --arg o "$OWNER_LOGIN" '[.reviews[] | select(.author.login == $o)] | last | .state // ""')
    [ "$approved" = "APPROVED" ] || fail "security PR needs Mohsin's approval (gate G2)"
  fi
fi

if [ "$restricted" = yes ]; then
  # restricted: the admin override ignores unresolved review conversations, so count them (first 100 threads;
  # more than that, or any doubt, stops the merge).
  # shellcheck disable=SC2016  # the $ names are GraphQL variables, not shell ones
  threads_json=$(gh api graphql -F owner='{owner}' -F repo='{repo}' -F number="$pr" -f query='query($owner:String!,$repo:String!,$number:Int!){repository(owner:$owner,name:$repo){pullRequest(number:$number){reviewThreads(first:100){pageInfo{hasNextPage} nodes{isResolved}}}}}') || fail "could not read the PR's review conversations"
  unresolved=$(printf '%s' "$threads_json" | jq -r '.data.repository.pullRequest.reviewThreads as $t | if ($t | type) == "object" and ($t.pageInfo.hasNextPage == false) and (($t.nodes | type) == "array") then [$t.nodes[] | select(.isResolved != true)] | length else "unknown" end') || unresolved=unknown
  [[ "$unresolved" =~ ^[0-9]+$ ]] || fail "could not tell whether the PR has unresolved review conversations (got '$unresolved'); the gate will not guess"
  [ "$unresolved" = "0" ] || fail "$unresolved review conversation(s) are unresolved; resolve them first"
fi

if [ "$needs_confirm" = yes ]; then
  # restricted: gate G2. Only a person at a terminal can pass: stdin and stdout must both be a terminal, so a
  # pipe, a redirect, a queue step or an agent's shell is refused. There is no option, variable or file that
  # skips this. The PR title is written by an agent, so control characters are stripped before it is shown.
  if ! { [ -t 0 ] && [ -t 1 ]; }; then
    fail "gate G2 for #$pr needs you at an interactive terminal (stdin and stdout both a terminal). Run the gate yourself in a terminal window, not from a script, a queue or a pipe. Nothing was merged"
  fi
  g2_title=$(j .title | LC_ALL=C tr -d '\000-\037\177' | cut -c1-150)
  echo
  echo "GATE G2: your approval is needed for this security PR."
  echo "  PR:    #$pr"
  echo "  Title: $g2_title"
  echo "  Head:  $head"
  echo "Read the diff at this exact commit on GitHub. To approve, type the first 12 characters of the head"
  printf 'commit (%s), or just press Enter to stop: ' "${head:0:12}"
  IFS= read -r typed || typed=""
  [ "$typed" = "${head:0:12}" ] || fail "G2 not confirmed: what you typed is not the first 12 characters of the head commit. Nothing was merged"
  if [ "$g2_recorded" = no ]; then
    printf 'g2:approve %s\n' "$head" > "$tmpd/g2-record.txt"
    gh pr comment "$pr" --body-file "$tmpd/g2-record.txt" >/dev/null || fail "G2 was confirmed, but the record comment could not be posted, so nothing was merged"
  fi
fi

echo "MERGE GATE: YES for #$pr ($id, closes #$issue, head ${head:0:7}). Merging."
# --match-head-commit refuses the merge if someone pushed after the checks above ran.
if [ "$restricted" = yes ]; then
  # restricted: the admin override, because GitHub holds the owner's own PR for a review the owner cannot give.
  gh pr merge "$pr" --squash --delete-branch --match-head-commit "$head" --admin
else
  gh pr merge "$pr" --squash --delete-branch --match-head-commit "$head"
fi
