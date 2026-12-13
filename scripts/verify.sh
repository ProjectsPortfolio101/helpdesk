#!/usr/bin/env bash
# `pnpm verify`: runs every quality gate, locally and in CI (.github/workflows/verify.yml), so the two
# can never drift apart. INFRA-01 (SEC-04, SEC-05, QA-01, A11Y-05, PERF-04, PERF-05).
#
# Every step runs even when an earlier one fails, so one run reports everything that is wrong, and a
# type error is never hidden behind a lint error. The summary names each failed step; the exit code
# is non-zero if any failed. gitleaks is not a step here: secret-scan.yml reports it in CI and the
# lefthook pre-commit hook runs it locally.
set -u

# Step name -> the root package.json script it runs. Order: cheapest and most common failures first.
# check:boundaries and check:tokens (INFRA-03) are the workspace dependency table and the theme copy.
STEPS=(format:check check:boundaries check:tokens lint typecheck test:unit test:integration test:e2e test:axe bundle-size audit osv test:infra-static)

failed=()
for step in "${STEPS[@]}"; do
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::group::verify step: ${step}"
  echo "==> verify step: ${step}"
  if ! pnpm run --silent "${step}"; then
    failed+=("${step}")
    echo "!!! verify step FAILED: ${step}"
    [ -n "${GITHUB_ACTIONS:-}" ] && echo "::error title=verify step failed::${step}"
  fi
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::endgroup::"
done

if [ "${#failed[@]}" -ne 0 ]; then
  echo
  echo "verify FAILED. Failing steps: ${failed[*]}"
  exit 1
fi
echo
echo "verify passed: ${STEPS[*]}"
