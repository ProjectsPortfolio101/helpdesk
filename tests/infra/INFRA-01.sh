#!/usr/bin/env bash
# INFRA-01 acceptance checks (CI + monorepo skeleton). One function per Gherkin scenario in
# docs/stories/INFRA-01.md; every check works in a throwaway clone of the current branch's HEAD
# (committed state only), never touches the working tree, never pushes, and cleans up on exit.
# Prints "@INFRA-01 <scenario title>: PASS|FAIL <reason>"; exits non-zero if any check fails.
# NOT part of `pnpm verify` (it runs verify itself). Needs: bash, git, jq, node, pnpm, network.
# Assumed names (from the story): root scripts `verify` and `lint`; workflow .github/workflows/verify.yml.

set -u

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/infra01.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

# Non-interactive pnpm/git; fixed identity via env so no git config is ever written.
export CI=true
export GIT_AUTHOR_NAME="INFRA-01 test" GIT_AUTHOR_EMAIL="infra01@example.com"
export GIT_COMMITTER_NAME="INFRA-01 test" GIT_COMMITTER_EMAIL="infra01@example.com"

# Workspaces from "Definitions and values" (each must be named @helpdesk/<folder>).
APPS="api worker web widget"
PKGS="api-spec domain db rules realtime email ai ui i18n typescript-config eslint-config"

FAILS=0
report() { # report PASS|FAIL "<scenario title>" "<reason>"
  [ "$1" = FAIL ] && FAILS=$((FAILS + 1))
  printf '@INFRA-01 %s: %s %s\n' "$2" "$1" "$3"
}
pass() { report PASS "$1" "${2:-}"; }
fail() { report FAIL "$1" "$2"; }

in_dir() { local d="$1"; shift; ( cd "$d" && "$@" ); }
first_line() { head -n 1 | cut -c1-200; }

# new_clone <name>: clones the branch HEAD into $TMP/<name>; prints the path.
new_clone() {
  git clone -q --no-hardlinks "$REPO" "$TMP/$1" 2>/dev/null && printf '%s' "$TMP/$1"
}

# install_clone <dir>: pnpm install --frozen-lockfile; on failure prints a one-line reason, returns 1.
install_clone() {
  local d="$1" out
  [ -f "$d/package.json" ] || { echo "no root package.json (monorepo skeleton missing)"; return 1; }
  [ -f "$d/pnpm-lock.yaml" ] || { echo "pnpm-lock.yaml not committed"; return 1; }
  out="$(in_dir "$d" pnpm install --frozen-lockfile 2>&1)" ||
    { echo "pnpm install --frozen-lockfile failed: $(printf '%s' "$out" | tail -n 1 | cut -c1-160)"; return 1; }
}

# prepared_clone <name>: clone + install; sets CLONE, or sets REASON and returns 1.
prepared_clone() {
  CLONE="$(new_clone "$1")" || { REASON="git clone of $REPO failed"; return 1; }
  REASON="$(install_clone "$CLONE")" || return 1
}

# --- Scenario: Monorepo skeleton installs and builds -------------------------------------------
check_skeleton() {
  local t="Monorepo skeleton installs and builds" d w name
  d="$(new_clone skeleton)" || { fail "$t" "git clone failed"; return; }
  [ -f "$d/package.json" ] || { fail "$t" "no root package.json: monorepo skeleton missing"; return; }
  jq -e '.packageManager | test("^pnpm@12\\.")' "$d/package.json" >/dev/null 2>&1 ||
    { fail "$t" "root package.json packageManager is not pnpm@12.x"; return; }
  jq -e '.engines.node | test("26")' "$d/package.json" >/dev/null 2>&1 ||
    { fail "$t" "root package.json engines.node does not pin Node 26"; return; }
  [ -f "$d/pnpm-workspace.yaml" ] || { fail "$t" "pnpm-workspace.yaml missing"; return; }
  grep -q 'minimumReleaseAge' "$d/pnpm-workspace.yaml" ||
    { fail "$t" "minimumReleaseAge not set in pnpm-workspace.yaml"; return; }
  for w in $(printf 'apps/%s ' $APPS) $(printf 'packages/%s ' $PKGS); do
    [ -f "$d/$w/package.json" ] || { fail "$t" "workspace $w has no package.json"; return; }
    name="$(jq -r .name "$d/$w/package.json")"
    [ "$name" = "@helpdesk/${w#*/}" ] || { fail "$t" "$w is named '$name', expected @helpdesk/${w#*/}"; return; }
    [ -f "$d/$w/src/index.ts" ] || { fail "$t" "$w/src/index.ts placeholder missing"; return; }
    case "$w" in
      packages/typescript-config) ;;
      *) grep -q '@helpdesk/typescript-config' "$d/$w/tsconfig.json" 2>/dev/null ||
           { fail "$t" "$w/tsconfig.json does not extend @helpdesk/typescript-config"; return; } ;;
    esac
  done
  REASON="$(install_clone "$d")" || { fail "$t" "$REASON"; return; }
  in_dir "$d" pnpm verify >"$TMP/skeleton.log" 2>&1 ||
    { fail "$t" "pnpm verify failed: $(tail -n 1 "$TMP/skeleton.log" | cut -c1-160)"; return; }
  pass "$t" "install + verify succeed on all 4 apps and 11 packages"
}

# --- Scenario: CI runs on every pull request ---------------------------------------------------
check_ci_wiring() {
  local t="CI runs on every pull request" wf="$REPO/.github/workflows/verify.yml" pj="$REPO/package.json" s jobs
  [ -f "$wf" ] || { fail "$t" ".github/workflows/verify.yml does not exist"; return; }
  grep -Eq '^[[:space:]]*pull_request:?' "$wf" || { fail "$t" "verify.yml has no pull_request trigger"; return; }
  # Exactly one job, so exactly one status; its id (or explicit name) must be `verify`.
  jobs="$(awk '/^jobs:/{j=1;next} j && /^[^ #]/{j=0} j && /^  [A-Za-z0-9_-]+:[[:space:]]*$/{gsub(/[ :]/,"");print}' "$wf")"
  [ "$jobs" = "verify" ] || { fail "$t" "verify.yml jobs are [$(echo $jobs)], expected exactly one job: verify"; return; }
  if awk '/^  verify:/{j=1;next} j && /^  [^ ]/{j=0} j && /^    name:/{print}' "$wf" | grep -vqE 'name:[[:space:]]*"?verify"?[[:space:]]*$'; then
    fail "$t" "job verify has a display name other than 'verify'"; return
  fi
  [ -f "$pj" ] || { fail "$t" "no root package.json, so no verify script for CI to run"; return; }
  # Every step named in the scenario needs a root script, and CI must run it (directly or via verify).
  for s in lint typecheck unit integration e2e axe bundle audit osv; do
    jq -e --arg s "$s" '.scripts // {} | keys[] | select(test($s; "i"))' "$pj" >/dev/null 2>&1 ||
      { fail "$t" "no root script for step '$s' (one script per step)"; return; }
  done
  grep -q 'pnpm verify' "$wf" ||
    { fail "$t" "verify.yml does not run 'pnpm verify' (CI must run the same checks as local)"; return; }
  [ -f "$REPO/.github/workflows/secret-scan.yml" ] || { fail "$t" "secret-scan.yml was removed (must stay)"; return; }
  pass "$t" "verify.yml: pull_request trigger, single job 'verify' running pnpm verify with all steps"
}

# --- Scenario: A failing check blocks the pull request -----------------------------------------
check_type_error() {
  local t="A failing check blocks the pull request" out rc
  prepared_clone typeerr || { fail "$t" "$REASON"; return; }
  printf 'const n: number = "not a number";\nexport default n;\n' >"$CLONE/apps/api/src/infra01-type-error.ts"
  out="$(in_dir "$CLONE" pnpm verify 2>&1)"; rc=$?
  [ $rc -ne 0 ] || { fail "$t" "pnpm verify exited 0 despite a type error"; return; }
  printf '%s' "$out" | grep -Eq 'TS2322|not assignable' ||
    { fail "$t" "verify failed but not on the type error: $(printf '%s' "$out" | tail -n 1 | cut -c1-120)"; return; }
  printf '%s' "$out" | grep -qi 'typecheck' ||
    { fail "$t" "verify failed on the type error but output never names the typecheck step"; return; }
  pass "$t" "verify exits non-zero and names typecheck"
}

# --- Scenario: Vulnerable dependencies fail the build ------------------------------------------
# lodash 4.17.20 carries GHSA-35jh-r3h4-6jhm (CVE-2021-23337, command injection via _.template,
# severity high; fixed in 4.17.21). Needs network for install and for the advisory databases.
check_vulnerable_dep() {
  local t="Vulnerable dependencies fail the build" out rc pj
  prepared_clone vuln || { fail "$t" "$REASON"; return; }
  pj="$CLONE/apps/api/package.json"
  jq '.dependencies.lodash = "4.17.20"' "$pj" >"$TMP/pj.json" && cp "$TMP/pj.json" "$pj"
  out="$(in_dir "$CLONE" pnpm install --no-frozen-lockfile 2>&1)" ||
    { fail "$t" "could not add lodash@4.17.20 to the clone (network?): $(printf '%s' "$out" | tail -n 1 | cut -c1-120)"; return; }
  out="$(in_dir "$CLONE" pnpm verify 2>&1)"; rc=$?
  [ $rc -ne 0 ] || { fail "$t" "pnpm verify exited 0 with lodash@4.17.20 (GHSA-35jh-r3h4-6jhm)"; return; }
  printf '%s' "$out" | grep -qi 'lodash' ||
    { fail "$t" "verify failed but output never names the package lodash"; return; }
  printf '%s' "$out" | grep -Eqi 'audit|osv' ||
    { fail "$t" "verify failed naming lodash but not via the audit/OSV step"; return; }
  pass "$t" "verify fails in audit/OSV naming lodash"
}

# make_secret_commit <dir>: commits a file holding a GitHub-PAT-shaped string (gitleaks rule
# github-pat: gh + p_ + 36 alphanumerics). Built from parts at run time so this file stays clean.
# Hooks run only if the clone had `pnpm install` (lefthook installs them); a bare clone has none.
# Output of git commit goes to $TMP/commit.log. Returns git commit's exit status.
make_secret_commit() {
  local d="$1" p1=gh p2=p_ tok
  tok="${p1}${p2}$(LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom | head -c 36)"
  printf 'github_token = "%s"\n' "$tok" >"$d/infra01-secret.txt"
  git -C "$d" add infra01-secret.txt
  git -C "$d" commit -q -m "infra01 fixture" >"$TMP/commit.log" 2>&1
}

# --- Scenario Outline row 1: the pre-commit hook -----------------------------------------------
check_secret_precommit() {
  local t="Secrets are caught before they land [the pre-commit hook]" before after
  prepared_clone hook || { fail "$t" "$REASON"; return; }
  [ -f "$CLONE/lefthook.yml" ] || { fail "$t" "lefthook.yml missing, no pre-commit hook configured"; return; }
  before="$(git -C "$CLONE" rev-parse HEAD)"
  if make_secret_commit "$CLONE"; then
    fail "$t" "commit containing a token-shaped string was accepted (hook not installed or not scanning)"; return
  fi
  after="$(git -C "$CLONE" rev-parse HEAD)"
  [ "$before" = "$after" ] || { fail "$t" "HEAD moved although commit reported failure"; return; }
  # A refusal because gitleaks is absent would be the wrong reason: insist it came from a scan.
  if grep -Eqi 'not found|no such file|ENOENT' "$TMP/commit.log"; then
    fail "$t" "commit refused only because a tool is missing: $(grep -Ei 'not found|no such file|ENOENT' "$TMP/commit.log" | first_line)"; return
  fi
  grep -Eqi 'gitleaks|leaks? found|secret' "$TMP/commit.log" ||
    { fail "$t" "commit refused but output does not mention gitleaks/secret: $(first_line <"$TMP/commit.log")"; return; }
  pass "$t" "commit refused by the gitleaks hook"
}

# --- Scenario Outline row 2: CI gitleaks -------------------------------------------------------
# Runs the same command .github/workflows/secret-scan.yml runs (gitleaks git, PR range), against a
# bare clone (no hooks installed) whose last commit holds a token. Needs the gitleaks binary
# (CI pins 8.28.0).
check_secret_ci() {
  local t="Secrets are caught before they land [CI gitleaks]" wf="$REPO/.github/workflows/secret-scan.yml" d out
  grep -q 'gitleaks git' "$wf" 2>/dev/null || { fail "$t" "secret-scan.yml no longer runs 'gitleaks git'"; return; }
  command -v gitleaks >/dev/null 2>&1 ||
    { fail "$t" "gitleaks binary not installed locally (CI uses 8.28.0); install it to run this check"; return; }
  d="$(new_clone ci-gitleaks)" || { fail "$t" "git clone failed"; return; }
  make_secret_commit "$d" || { fail "$t" "could not create fixture commit"; return; }
  if out="$(in_dir "$d" gitleaks git --redact --verbose --log-opts="HEAD~1..HEAD" . 2>&1)"; then
    fail "$t" "gitleaks exited 0 on a commit with a token-shaped string"; return
  fi
  printf '%s' "$out" | grep -qi 'leaks found' ||
    { fail "$t" "gitleaks failed without reporting a leak: $(printf '%s' "$out" | tail -n 1 | cut -c1-120)"; return; }
  pass "$t" "gitleaks reports the leak and exits non-zero"
}

# --- Scenario: Lint runs on TypeScript 7 -------------------------------------------------------
check_lint() {
  local t="Lint runs on TypeScript 7" f out rc before after pjs
  prepared_clone lint || { fail "$t" "$REASON"; return; }
  # No script may autofix: lint must report, not rewrite.
  pjs="$(ls "$CLONE/package.json" "$CLONE"/apps/*/package.json "$CLONE"/packages/*/package.json)"
  # shellcheck disable=SC2086
  if jq -e '.scripts // {} | to_entries[] | select(.key | test("lint")) | select(.value | test("--fix"))' $pjs >/dev/null 2>&1; then
    fail "$t" "a lint script passes --fix (autofix must be off)"; return
  fi
  f="$CLONE/apps/api/src/infra01-floating.ts"
  # Line 4 is the un-awaited promise (typescript/no-floating-promises needs type information).
  printf 'async function work(): Promise<void> {}\n\nexport function run(): void {\n  work();\n}\n' >"$f"
  before="$(cksum <"$f")"
  out="$(in_dir "$CLONE" pnpm lint 2>&1)"; rc=$?
  after="$(cksum <"$f")"
  [ "$before" = "$after" ] || { fail "$t" "lint modified the file (autofix must be off)"; return; }
  [ $rc -ne 0 ] || { fail "$t" "pnpm lint exited 0 despite an unhandled promise"; return; }
  printf '%s' "$out" | grep -Eq 'infra01-floating\.ts:[0-9]+' ||
    { fail "$t" "lint failed but output has no file:line for infra01-floating.ts"; return; }
  printf '%s' "$out" | grep -qi 'floating' ||
    { fail "$t" "lint failed but not on the floating-promise rule (type-aware rules not on?)"; return; }
  pass "$t" "pnpm lint fails naming infra01-floating.ts line, file unchanged"
}

if [ -n "$(git -C "$REPO" status --porcelain 2>/dev/null)" ]; then
  echo "note: working tree has uncommitted changes; checks run against the committed HEAD only" >&2
fi

check_skeleton
check_ci_wiring
check_type_error
check_vulnerable_dep
check_secret_precommit
check_secret_ci
check_lint

if [ "$FAILS" -ne 0 ]; then
  echo "INFRA-01: $FAILS check(s) failed" >&2
  exit 1
fi
echo "INFRA-01: all checks passed"
