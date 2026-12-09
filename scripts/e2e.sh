#!/usr/bin/env bash
# Runs the Playwright suites for `pnpm test:e2e` and `pnpm test:axe` (INFRA-01; A11Y-05).
# Usage: scripts/e2e.sh e2e|axe
#
# Playwright is added by the first story that writes an e2e test (test-engineer lane, with
# e2e/playwright.config.ts). Until that config exists there is nothing to run, so the step passes
# explicitly instead of failing on "no tests"; it starts biting the moment the config lands.
# axe tests are tagged @axe; e2e runs everything else. Both skip when nothing relevant is affected
# by the change (compared against the PR merge base), which keeps PR runs fast.
set -eu

kind="${1:?usage: e2e.sh e2e|axe}"
config="e2e/playwright.config.ts"

if [ ! -f "$config" ]; then
  echo "No $config yet: ${kind} step wired, 0 tests (passes until the first e2e story lands)."
  exit 0
fi

# Decide whether this change can affect e2e. Run when (a) a workspace is affected per turbo, or
# (b) the e2e tests or Playwright config themselves changed: e2e/ is not a workspace, so turbo cannot
# see edits there. Any doubt (no base to compare with, push to main) means run everything.
# turbo errors are not hidden: a turbo failure fails this step (set -e + pipefail).
set -o pipefail

base_ref="${TURBO_SCM_BASE:-}"
[ -z "$base_ref" ] && [ -n "${GITHUB_BASE_REF:-}" ] && base_ref="origin/${GITHUB_BASE_REF}"
[ -z "$base_ref" ] && base_ref="origin/main"

run=""
if [ "${GITHUB_EVENT_NAME:-}" = "push" ]; then
  run="push build: running everything"
elif ! merge_base="$(git merge-base HEAD "$base_ref" 2>/dev/null)"; then
  run="no merge base with ${base_ref}: running everything"
else
  changed_e2e="$(git diff --name-only "$merge_base" -- e2e playwright.config.ts 'playwright.config.*' | head -n 1)"
  if [ -n "$changed_e2e" ]; then
    run="e2e files changed versus ${base_ref} (${changed_e2e})"
  else
    affected_json="$(pnpm exec turbo ls --affected --output=json)"
    affected="$(printf '%s' "$affected_json" | node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        console.log(JSON.parse(s).packages.count);
      });')"
    if [ "$affected" != "0" ]; then run="${affected} workspace(s) affected"; fi
  fi
fi

if [ -z "$run" ]; then
  echo "No workspace or e2e file affected by this change: skipping ${kind}."
  exit 0
fi
echo "Running ${kind}: ${run}"

if [ "$kind" = "axe" ]; then
  pnpm exec playwright test --config "$config" --pass-with-no-tests --grep @axe
else
  pnpm exec playwright test --config "$config" --pass-with-no-tests --grep-invert @axe
fi
