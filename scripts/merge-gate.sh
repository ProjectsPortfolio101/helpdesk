#!/usr/bin/env bash
# The only way a story PR reaches main. Run by the orchestrator: scripts/merge-gate.sh <pr-number>
# Merges (squash) only when every check below passes. Branch protection on GitHub enforces the
# same rules server-side, so this script is a convenience and a second line, not the only line.
set -euo pipefail
pr=${1:?usage: scripts/merge-gate.sh <pr-number>}
OWNER_LOGIN=${OWNER_LOGIN:?set OWNER_LOGIN to the repo owner GitHub login}
fail() { echo "MERGE GATE: NO. $1" >&2; exit 1; }

json=$(gh pr view "$pr" --json number,title,body,baseRefName,headRefName,isDraft,labels,reviews,comments,statusCheckRollup,mergeable)
j() { printf '%s' "$json" | jq -r "$1"; }

[ "$(j .baseRefName)" = "main" ] || fail "base branch must be main"
[[ "$(j .headRefName)" =~ ^story/[A-Z]+-[0-9]+[a-z]?- ]] || fail "head branch must be story/<ID>-<slug>"
id=$(j .headRefName | sed -E 's#^story/([A-Z]+-[0-9]+[a-z]?)-.*#\1#')
[[ "$(j .title)" == "$id:"* ]] || fail "title must start with '$id:'"
[ "$(j .isDraft)" = "false" ] || fail "PR is still a draft"
[ "$(j .mergeable)" = "MERGEABLE" ] || fail "PR is not mergeable (conflicts or blocked)"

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

# Agent verdicts: latest marker per role must be approve
verdict() {
  printf '%s' "$json" | jq -r '.comments[].body' | grep -Eo "verdict:$1:[a-z]+" | tail -1 | cut -d: -f3 || true
}
[ "$(verdict code-review)" = "approve" ] || fail "code-reviewer has not approved"
[ "$(verdict qa)" = "approve" ] || fail "test-engineer (QA) has not approved"

# Security PRs: security-reviewer plus Mohsin (gate G2)
if j '.labels[].name' | grep -qx security; then
  [ "$(verdict security)" = "approve" ] || fail "security-reviewer has not approved"
  approved=$(printf '%s' "$json" | jq -r --arg o "$OWNER_LOGIN" '[.reviews[] | select(.author.login == $o)] | last | .state // ""')
  [ "$approved" = "APPROVED" ] || fail "security PR needs Mohsin's approval (gate G2)"
fi

echo "MERGE GATE: YES for #$pr ($id, closes #$issue). Merging."
gh pr merge "$pr" --squash --delete-branch
