# Changelog

All notable changes to this project are recorded here, grouped by build phase. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## P0 Foundations (in progress)

### Added

- INFRA-01 Check every pull request with CI on a monorepo skeleton. Every pull request now gets one
  required `verify` check that covers lint, typecheck, unit, integration, end-to-end, accessibility,
  bundle size and vulnerable dependencies, secrets are blocked at commit and in CI, and Renovate
  opens dependency update pull requests.

### Cut

- None yet.
