#!/usr/bin/env bash
# The only way a story PR reaches main. Run by the orchestrator: scripts/merge-gate.sh <pr-number>
# Merges (squash) only when every check below passes. Branch protection on GitHub enforces the
# same rules server-side, so this script is a convenience and a second line, not the only line.
# Accepted head branches: story/<ID>-<slug>, design/<ID>-<slug>, adr/<ID>-<slug>.
# meta/hardening v2: changes 1 to 3 of the first version are kept; v2 adds the plain BLOCKED message
# and makes the verdict-commit match stricter (code-review finding 6 and the SHA nits on PR 230).
set -euo pipefail
pr=${1:?usage: scripts/merge-gate.sh <pr-number>}
OWNER_LOGIN=${OWNER_LOGIN:?set OWNER_LOGIN to the repo owner GitHub login}
fail() { echo "MERGE GATE: NO: $1" >&2; exit 1; }

json=$(gh pr view "$pr" --json number,title,body,baseRefName,headRefName,headRefOid,isDraft,labels,reviews,reviewDecision,comments,statusCheckRollup,mergeable,mergeStateStatus)
j() { printf '%s' "$json" | jq -r "$1"; }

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
  REVIEW_REQUIRED) fail "waiting for Mohsin's code-owner approval on GitHub" ;;
  CHANGES_REQUESTED) fail "a reviewer has requested changes on GitHub" ;;
esac
case "$(j '.mergeStateStatus // ""')" in
  CLEAN|HAS_HOOKS) ;;
  BLOCKED)
    if [ -z "$decision" ]; then
      fail "GitHub is blocking the merge and gives no review decision. Most likely it is waiting for Mohsin's code-owner approval on GitHub, or a required check has not passed. Read the merge box on the PR"
    fi
    fail "GitHub reports the PR as BLOCKED (a required review or check is missing)" ;;
  BEHIND) fail "the branch is behind main; update it first" ;;
  *) fail "GitHub merge state is '$(j '.mergeStateStatus // ""')', not CLEAN" ;;
esac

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
verdict_body() { # latest comment containing a verdict marker for role $1
  printf '%s' "$json" | jq -r --arg r "$1" '[.comments[].body | select(test("verdict:" + $r + ":[a-z]+"))] | last // ""'
}
verdict() { # latest marker state for role $1 ("" when none)
  verdict_body "$1" | grep -Eo "verdict:$1:[a-z]+" | tail -1 | cut -d: -f3 || true
}
# A commit id counts only when it stands alone as a word of 7 to 40 hex characters. Words glued to other
# characters (x1234567, 0x1234567, a 64-character hash), and anything written with a leading # (a colour
# such as #047857a, or an issue number), are never read as a commit. The head matches only when the
# word is a prefix of it, so an unrelated hex string cannot satisfy the check.
verdict_sha() { # commit named in the latest verdict comment for role $1: "ok" when it is the head, else what was named
  verdict_body "$1" | jq -Rrs --arg head "$head" '
    [scan("(?<![#\\w])[0-9a-fA-F]{7,40}\\b") | ascii_downcase] as $t
    | if any($t[]; . as $x | ($x | length) >= 7 and ($head | startswith($x))) then "ok"
      else (([$t[] | select(test("[0-9]"))] + $t)[0] // "none") end'
}
check_verdict() { # role, failure message when not approved
  [ "$(verdict "$1")" = "approve" ] || fail "$2"
  local named; named=$(verdict_sha "$1")
  [ "$named" = "ok" ] || fail "$1 verdict is for $named, head is ${head:0:7}"
}
check_verdict code-review "code-reviewer has not approved"
check_verdict qa "test-engineer (QA) has not approved"

# Security PRs: security-reviewer plus Mohsin (gate G2)
if j '.labels[].name' | grep -qx security; then
  check_verdict security "security-reviewer has not approved"
  approved=$(printf '%s' "$json" | jq -r --arg o "$OWNER_LOGIN" '[.reviews[] | select(.author.login == $o)] | last | .state // ""')
  [ "$approved" = "APPROVED" ] || fail "security PR needs Mohsin's approval (gate G2)"
fi

echo "MERGE GATE: YES for #$pr ($id, closes #$issue, head ${head:0:7}). Merging."
# --match-head-commit refuses the merge if someone pushed after the checks above ran.
gh pr merge "$pr" --squash --delete-branch --match-head-commit "$head"
