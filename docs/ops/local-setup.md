# Local setup

This guide gets the repository running on a Mac mini (macOS, arm64) or a Linux machine (amd64). It
covers the tools, the checks you run before a pull request, and dependency updates.

## 1. Prerequisites

| Tool | Version | Check it |
| --- | --- | --- |
| Node | 26 LTS, exactly the version in `.node-version` (26.14.0) | `node --version` |
| pnpm | 12, from the `packageManager` field in `package.json` (pnpm@12.26.0) | `pnpm --version` |
| gitleaks | Any recent version, on your `PATH` | `gitleaks version` |
| shellcheck | Optional, for the infra test scripts | `shellcheck --version` |

Install gitleaks on macOS with Homebrew:

```bash
brew install gitleaks
```

The pre-commit hook needs `gitleaks` on your `PATH`. CI pins its own gitleaks version in
`.github/workflows/secret-scan.yml`, so your local version does not have to match it.

If `node --version` does not show `v26.14.0` or later in the 26 series, install Node 26 and put it
first on your `PATH` before you continue.

## 2. Install

From the repository root:

```bash
pnpm install
```

`pnpm install` runs the root `prepare` script, which installs the git hooks from `lefthook.yml`.

### What the pre-commit hook does

When you commit, the hook runs two checks in this order:

1. `gitleaks` scans the staged changes for secrets. A match refuses the commit.
2. `lint-staged` formats staged files with Prettier and runs Oxlint and ESLint on staged `.ts` and
   `.tsx` files. These checks do not autofix.

## 3. Run every check

```bash
pnpm verify
```

`scripts/verify.sh` runs these steps in order:

1. `format:check` (Prettier)
2. `lint` (Oxlint type-aware, then ESLint)
3. `typecheck` (TypeScript 7)
4. `test:unit`
5. `test:integration`
6. `test:e2e`
7. `test:axe` (accessibility)
8. `bundle-size`
9. `audit` (`pnpm audit`, high and above)
10. `osv` (OSV database check)

Every step runs, even when an earlier one fails. At the end, the script lists the failing steps and
exits non-zero. A single run therefore shows all the problems at once.

CI runs the same command as the single required check named `verify`.

## 4. Run one story's tests

Each story's tests carry its ID, such as `@INFRA-01`. Run them with:

```bash
pnpm test --filter <package> -- -t "@<ID>"
```

For example, `pnpm test --filter @helpdesk/domain -- -t "@INFRA-01"`.

To run the INFRA-01 checks:

```bash
bash tests/infra/INFRA-01.sh
```

Each check prints `PASS` or `FAIL` with a reason. The script exits non-zero if any check fails. These
checks run `pnpm verify` in a throwaway clone, so they take a while.

## 5. The OSV allowlist

`scripts/osv-allowlist.txt` lists advisories that `pnpm osv` accepts even though OSV gives them no
usable severity. Use it only after someone has reviewed the advisory.

- One advisory per line: an advisory ID or alias, then a reason and a review date.
- Lines starting with `#` are comments.
- The file is empty on purpose. A record with no severity fails the build until it is reviewed and
  listed here with a reason.

High and critical advisories can never be allowlisted, listed or not. Fix them by updating the
package.

## 6. Dependency updates

- **Renovate** opens dependency update pull requests from `renovate/*` branches. It waits 7 days
  after a release before it proposes the version (`minimumReleaseAge` in `renovate.json` and
  `pnpm-workspace.yaml`).
- Mohsin reviews and merges Renovate pull requests once `verify` is green. The merge gate only
  merges `story/*` branches, so it does not merge these.
- **Dependabot** sends security alerts only. The repository has no `.github/dependabot.yml`
  version updates.
