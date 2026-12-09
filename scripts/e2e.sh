#!/usr/bin/env bash
# Runs the Playwright suites for `pnpm test:e2e` and `pnpm test:axe` (INFRA-01; A11Y-05).
# Usage: scripts/e2e.sh e2e|axe
#
# Playwright is added by the first story that writes an e2e test (test-engineer lane, with
# e2e/playwright.config.ts). Until that config exists there is nothing to run, so the step passes
# explicitly instead of failing on "no tests"; it starts biting the moment the config lands.
# axe tests are tagged @axe; e2e runs everything else. Both skip when no workspace is affected
# by the change (turbo --affected compares against the PR base), which keeps PR runs fast.
set -eu

kind="${1:?usage: e2e.sh e2e|axe}"
config="e2e/playwright.config.ts"

if [ ! -f "$config" ]; then
  echo "No $config yet: ${kind} step wired, 0 tests (passes until the first e2e story lands)."
  exit 0
fi

affected="$(pnpm exec turbo ls --affected --output=json 2>/dev/null | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    console.log(JSON.parse(s).packages.count);
  });')"
if [ "$affected" = "0" ]; then
  echo "No workspace affected by this change: skipping ${kind}."
  exit 0
fi

if [ "$kind" = "axe" ]; then
  pnpm exec playwright test --config "$config" --pass-with-no-tests --grep @axe
else
  pnpm exec playwright test --config "$config" --pass-with-no-tests --grep-invert @axe
fi
