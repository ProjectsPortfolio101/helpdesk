#!/usr/bin/env bash
# Move a story issue on the "Helpdesk build" project board, or set its roadmap dates.
# Orchestrator only. Adds the issue to the board first if it is not on it.
#   scripts/board.sh <issue-number> "<Status>"
#       Status: Backlog, Ready, In progress, In review, Needs Mohsin, Done
#   scripts/board.sh <issue-number> --dates <start YYYY-MM-DD> <target YYYY-MM-DD>
#       Sets the "Start date" and "Target date" fields that the Roadmap view uses.
# Needs gh with the `project` scope (gh auth refresh -s project) and jq.
# Set BOARD_NUMBER if the board is not project number 1 in the organisation.
set -euo pipefail
usage='usage: scripts/board.sh <issue> "<Status>" | scripts/board.sh <issue> --dates <start> <target>'
issue=${1:?$usage}
mode=${2:?$usage}
OWNER=${BOARD_OWNER:-ProjectsPortfolio101}
NUM=${BOARD_NUMBER:-1}
fail() { echo "BOARD: $1" >&2; exit 1; }
isdate() { [[ "$1" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ ]] || fail "'$1' is not YYYY-MM-DD"; }

if [ "$mode" = "--dates" ]; then
  start=${3:?$usage}; target=${4:?$usage}; isdate "$start"; isdate "$target"
else
  case "$mode" in
    Backlog|Ready|"In progress"|"In review"|"Needs Mohsin"|Done) ;;
    *) fail "unknown status '$mode'";;
  esac
fi

url=$(gh issue view "$issue" --json url --jq .url) || fail "issue #$issue not found"
pid=$(gh project view "$NUM" --owner "$OWNER" --format json --jq .id) \
  || fail "cannot open project $OWNER/$NUM (missing 'project' scope? run: gh auth refresh -s project)"
fields=$(gh project field-list "$NUM" --owner "$OWNER" --format json --limit 100)
fid() { printf '%s' "$fields" | jq -r --arg n "$1" '.fields[] | select(.name == $n) | .id'; }

item=$(gh project item-list "$NUM" --owner "$OWNER" --format json --limit 1000 \
  | jq -r --arg u "$url" '.items[] | select(.content.url == $u) | .id')
[ -n "$item" ] || item=$(gh project item-add "$NUM" --owner "$OWNER" --url "$url" --format json --jq .id)

if [ "$mode" = "--dates" ]; then
  for pair in "Start date=$start" "Target date=$target"; do
    name=${pair%%=*}; value=${pair#*=}; id=$(fid "$name")
    [ -n "$id" ] || fail "board has no '$name' field (see docs/guides/github-projects.md)"
    gh project item-edit --id "$item" --project-id "$pid" --field-id "$id" --date "$value" >/dev/null
  done
  echo "BOARD: #$issue dates $start to $target"
  exit 0
fi

sid=$(fid Status)
[ -n "$sid" ] || fail "board has no Status field"
oid=$(printf '%s' "$fields" | jq -r --arg s "$mode" '.fields[] | select(.name == "Status") | .options[] | select(.name == $s) | .id')
[ -n "$oid" ] || fail "Status has no option '$mode' (see docs/guides/github-projects.md)"
gh project item-edit --id "$item" --project-id "$pid" --field-id "$sid" --single-select-option-id "$oid" >/dev/null
echo "BOARD: #$issue -> $mode"
