# GitHub Marketplace review for the Helpdesk project

Read on 14 December 2026. Written by the devops-engineer agent as research only: nothing was installed, configured, committed or pushed, and the repository was not edited.
Every number from github.com was read on that date; the sources are listed under each part.

## Part 1. How the Marketplace was ranked

**What I read**

- Actions listing: <https://github.com/marketplace?type=actions> (37,315 Actions), read 14 Dec 2026. Pages 1 and 2 give the top 40.
- Apps listing: <https://github.com/marketplace?type=apps> (1,410 Apps), read 14 Dec 2026. Pages 1 and 2 give the top 40.
- Search used to find candidates: `https://github.com/marketplace?type=actions&query=<term>`, read 14 Dec 2026.
- Curated list Mohsin added: <https://github.com/sdras/awesome-actions> (28,518 stars, licence CC0-1.0). Read 14 Dec 2026. Its last commit is 1 Sep 2024 (GitHub API `pushed_at`), so it is over two years old and many entries are abandoned. I used it only as a source of ideas; see "How awesome-actions was used" below.

**Sort order**

- Both listings show "Sort: Popularity" and no other sort was in effect. The page does not show the other options in its HTML (the menu opens in the browser), and a `sort=` value in the web address is ignored: `created-desc`, `popularity-asc`, `best-match` and `name-asc` all returned the same first page. So the other sort options are **unconfirmed**.
- **Actions: "Popularity" is the star count of the Action's repository, highest first.** I checked all 40 entries below: the star counts fall in unbroken order (30,062 down to 3,595). The Marketplace publishes no install or usage count for Actions, only stars. Stars are a proxy for interest, not for use.
- **Apps: "Popularity" is the install count, highest first.** Each App's page shows "N installs"; the 40 below fall in order with one exception (rows 10 and 11 are 95 installs apart the wrong way round, most likely because counts moved between the listing and the page read).
- Consequence: the top 40 of either list is a list of what is common, not of what suits us. The top of the Actions list is full of profile-page toys and Armbian rebuild jobs. So I took the top 40 as the market picture, then searched by need (our manual-work list) and ranked by value to this project. The ranking method is in Part 2.

**Top 40 Actions (listing order, stars as shown on each Action's page, read 14 Dec 2026)**

| # | Action | Publisher | Verified creator | Stars |
| --- | --- | --- | --- | --- |
| 1 | TruffleHog OSS | trufflesecurity | yes | 30,062 |
| 2 | Metrics embed | lowlighter | no | 17,536 |
| 3 | The PR Agent | The-PR-Agent | no | 17,055 |
| 4 | yq - portable yaml processor | mikefarah | no | 16,520 |
| 5 | Prowler Security Scan | prowler-cloud | yes | 15,445 |
| 6 | OpenAI Codex Security | openai | yes | 14,723 |
| 7 | Super-Linter | super-linter | yes | 10,702 |
| 8 | Rebuild Armbian and Kernel | ophub | no | 10,452 |
| 9 | Claude Code Action Official | anthropics | yes | 10,309 |
| 10 | Checkout | actions | yes | 9,070 |
| 11 | Gosec Security Checker | securego | no | 9,039 |
| 12 | OpenCommit — improve commits with AI 🧙 | di-sukharev | no | 7,557 |
| 13 | GitHub Readme Streak Stats Action | DenverCoder1 | no | 7,225 |
| 14 | Avoid AI Writing Gate | conorbronsdon | no | 6,712 |
| 15 | jscpd-copy-paste-detector | kucherenko | no | 6,694 |
| 16 | SSH Remote Commands | appleboy | no | 6,254 |
| 17 | generate-snake-game-from-github-contribution-grid | Platane | no | 6,227 |
| 18 | GH Release | softprops | no | 5,806 |
| 19 | Cache | actions | yes | 5,617 |
| 20 | Rebuild Armbian | armbian | yes | 5,597 |
| 21 | Fallow - Codebase Intelligence | fallow-rs | no | 5,508 |
| 22 | Build and push Docker images | docker | yes | 5,449 |
| 23 | Lingo.Dev AI Localization | lingodotdev | no | 5,397 |
| 24 | GitHub Pages action | peaceiris | no | 5,379 |
| 25 | FTP Deploy | SamKirkland | no | 5,344 |
| 26 | run-digger | diggerhq | no | 5,117 |
| 27 | GitHub Script | actions | yes | 5,074 |
| 28 | Setup Node.js environment | actions | yes | 5,043 |
| 29 | Deploy to GitHub Pages | JamesIves | no | 4,609 |
| 30 | ChatGPT CodeReviewer | anc95 | no | 4,496 |
| 31 | Agent Beacon CI Telemetry | Asymptote-Labs | no | 4,478 |
| 32 | Upload a Build Artifact | actions | yes | 4,279 |
| 33 | typos-action | crate-ci | no | 4,250 |
| 34 | Dembrandt Drift Gate | dembrandt | no | 4,191 |
| 35 | datamodel-code-generator | datamodel-code-generator | no | 4,078 |
| 36 | Profile Readme Development Stats | anmol098 | no | 4,012 |
| 37 | Release Drafter | release-drafter | no | 3,957 |
| 38 | run-ansible-lint | ansible | yes | 3,943 |
| 39 | GitHub-Profile-Summary-Cards | vn7n24fzkq | no | 3,717 |
| 40 | Debugging with tmate | mxschmitt | no | 3,595 |

Source for the table: each Action's own page, `https://github.com/marketplace/actions/<slug>`, read 14 Dec 2026.

**Top 40 Apps (listing order, installs as shown on each App's page, read 14 Dec 2026)**

| # | App | Publisher | Verified | Installs |
| --- | --- | --- | --- | --- |
| 1 | Render | renderinc | no | 5,585,839 |
| 2 | LovableBot | GPT-Engineer-App | no | 2,658,527 |
| 3 | OpenCode | anomalyco | no | 639,042 |
| 4 | GitGuardian | GitGuardian | yes | 593,227 |
| 5 | Google Cloud Build | GoogleCloudBuild | no | 441,886 |
| 6 | CircleCI | circleci | yes | 427,954 |
| 7 | Atlassian (Jira) | atlassian | yes | 411,427 |
| 8 | Slack + GitHub | github | yes | 408,755 |
| 9 | CodeRabbit | coderabbitai | yes | 403,148 |
| 10 | Azure Pipelines | microsoft | yes | 388,545 |
| 11 | SonarQube Cloud | SonarSource | yes | 388,640 |
| 12 | Travis CI | travis-ci | no | 386,900 |
| 13 | Linear | linear | yes | 362,080 |
| 14 | Linear Code | linear | yes | 316,380 |
| 15 | AWS Connector for GitHub | AWS-CodeConnections | yes | 298,732 |
| 16 | Codemagic CI/CD | NevercodeHQ | yes | 275,146 |
| 17 | Snyk | snyk | no | 253,335 |
| 18 | Shopify | Shopify | no | 233,913 |
| 19 | Azure Boards | microsoft | yes | 140,298 |
| 20 | Azure Pipelines (OAuth) | microsoft | yes | 136,117 |
| 21 | Codecov (Code Coverage) | codecov | yes | 123,296 |
| 22 | WakaTime | wakatime | yes | 100,076 |
| 23 | Zed by Zed Industries | zed-industries | no | 98,734 |
| 24 | Aikido Security | AikidoSec | yes | 93,503 |
| 25 | Renovate (already installed here) | mend | no (as parsed from the page text; unconfirmed) | 90,959 |
| 26 | GitBook | GitbookIO | yes | 88,877 |
| 27 | ClickUp | clickup | no | 85,035 |
| 28 | Codacy | codacy | yes | 79,822 |
| 29 | Sourcery | sourcery-ai | yes | 74,916 |
| 30 | Builder.io Integration | BuilderIO | no | 70,215 |
| 31 | gitpod.io | gitpod-io | yes | 69,579 |
| 32 | Graphify Labs | Graphify-Labs | no | 69,051 |
| 33 | Graphite.dev | withgraphite | yes | 62,550 |
| 34 | giscus | giscus | yes | 58,474 |
| 35 | Imgbot | imgbot | yes | 53,557 |
| 36 | DeepSource | deepsourcelabs | yes | 52,472 |
| 37 | Greptile Apps | greptileai | no | 49,020 |
| 38 | KiloConnect | Kilo-Org | no | 47,524 |
| 39 | Microsoft Teams for GitHub | github | yes | 47,345 |
| 40 | cto.new | Engine-Labs | yes | 41,917 |

Source: `https://github.com/marketplace/<slug>` for each App, read 14 Dec 2026.

What the two lists tell us: almost every App in the top 40 is a hosted service that wants organisation permissions (CI, project tools, AI reviewers). That is the opposite of Mohsin's preference, and none of them removes a manual step on our list. Renovate (row 25) is the one we already run.

**How awesome-actions was used**

- Useful ideas found there, then checked against the live repositories: `hadolint-action` (Dockerfile lint), `action-shellcheck`, `codeowners-validator`, `create-issue-from-file`, `ghaction-github-labeler`, `dotenv-linter`, `peter-evans/create-pull-request`, `buildpulse-action` (flaky tests, a paid external service).
- Rejected from it on sight: anything that merges or approves (`automerge-action`, `hmarr/auto-approve-action`, `dependabot-auto-merge-action`, `autosquash`, `merge-pal-action`), because no Action may merge or approve here; `github-project-automation-plus`, which drives the old "classic" project cards and was last released 3 Jan 2024, while our board is a Projects v2 board; `ghacu`, which duplicates Renovate.
- Its Testing, Security and Linting sections are dominated by tools for other languages (PHP, Go, Python, Rust, Terraform) and by tools that were last touched before 2024. It adds nothing for a TypeScript monorepo beyond what the Marketplace search showed.
- Its Security section lists secret-manager plumbing and two scanners (Snyk and a Docker image scanner); none is a fit.

---

## Part 2. The 10 recommendations, ranked

**How I ranked them.** Value to this project = manual work removed from the orchestrator (the Opus agent, most expensive per token) plus tokens saved plus an error class prevented, then discounted for permissions, cost, noise and supply-chain risk. Ties go to the Action over the App, as Mohsin asked. Token savings are my estimate from how often the task happens, not a measurement; "low, medium, high" is relative inside this list.

**Two findings that change the shape of the list**

1. Several of Mohsin's wishes need **no Marketplace entry at all** because GitHub or our own tools already do it. They are in Part 3, under "No Action needed". The most useful: Vitest's built-in `github-actions` reporter writes failure annotations and a job summary that "highlights flaky tests that required retries" ([Vitest reporters](https://vitest.dev/guide/reporters), read 14 Dec 2026), and Playwright has a built-in `github` reporter for failure annotations ([Playwright reporters](https://playwright.dev/docs/test-reporters), read 14 Dec 2026). That is why a JUnit-report Action (`mikepenz/action-junit-report`, 432 stars) is not in the 10.
2. Value falls off after about pick 6. Picks 7 to 10 are real but small; each is a yes or no on its own.

**Nothing here depends on the restricted bot account.** Every pick runs with the repository's own `GITHUB_TOKEN`, except pick 1, which uses a short-lived token made from an organisation App that Mohsin creates himself.

### Summary table

| Rank | Name | Action or App | Replaces | Cost | Fits |
| --- | --- | --- | --- | --- | --- |
| 1 | `actions/create-github-app-token` | Action (needs the org App INFRA-14b already plans) | Orchestrator moving board cards and clearing `blocked` by hand | Free | INFRA-14b |
| 2 | `actions/github-script` (already pinned in `weekly-summary.yml`) | Action | Orchestrator work: issue creation with duplicate check, promise audit, merge-readiness digest, repeat-failure spotting, CODEOWNERS check, branch clean-up | Free | New stories (small, one per task) |
| 3 | `zizmorcore/zizmor-action` | Action | Reviewer reading workflows for injection and permission mistakes | Free | Beside INFRA-14c |
| 4 | `rhysd/actionlint` (binary, not on the Marketplace) | Tool run in a workflow step | Hand-checking workflow syntax; the proposed actionlint | Free | New story, or with INFRA-14c |
| 5 | `docker/setup-qemu-action` + `setup-buildx-action` + `build-push-action` | Action (3) | Me running `docker buildx` by hand for both CPU types | Free for public repos (build time grows with emulation) | INFRA-02 / new CI story |
| 6 | `actions/upload-artifact` | Action | Re-running failed Playwright and visual tests to see them | Free (storage quota unconfirmed) | Playwright story |
| 7 | `actions/dependency-review-action` | Action | Reading a PR's lockfile change for new vulnerable or oddly licensed packages | Free for public repos | New story, small |
| 8 | `hadolint/hadolint-action` | Action | Reviewing Dockerfiles by eye (floating tags, bad layers) | Free | INFRA-02 |
| 9 | `release-drafter/release-drafter` | Action | Docs-agent changelog PRs | Free | New story, needs Mohsin's decision |
| 10 | `lycheeverse/lychee-action` | Action | Checking links and anchors between docs by eye | Free | New story, optional |

No App is in the 10. Part 3 says why for each App I looked at.

### Pick 1. `actions/create-github-app-token`

| Field | Detail |
| --- | --- |
| Publisher, type | `actions` (GitHub's own organisation), Action. Verified creator: yes ([Marketplace page](https://github.com/marketplace/actions/create-github-app-token), read 14 Dec 2026) |
| Latest release | v3.4.0, 18 Nov 2026 ([release](https://github.com/actions/create-github-app-token/releases/tag/v3.4.0), read 14 Dec 2026) |
| Stars | 934 (14 Dec 2026) |
| Removes | The orchestrator moving cards with `scripts/board.sh` and adding or clearing `blocked` and `needs-mohsin` by hand. This Action is the credential step of INFRA-14b. The default `GITHUB_TOKEN` "is scoped to the repository level and cannot access projects"; GitHub recommends an App for organisation projects ([GitHub Docs](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions), read 14 Dec 2026) |
| Token saving per week | **High.** Each story needs about three card moves by hand (In progress, In review, Needs Mohsin; Backlog and Done are already automatic) plus label changes, each a model turn with its output; the automation does them with no model at all, every story, all phases |
| Permissions it needs | In the workflow: `contents: read`, and the job's own needs. On the App (created once by Mohsin, installed on `helpdesk` only): organisation Projects read and write; repository Pull requests, Issues and Metadata read (as drafted in INFRA-14b open question 1). Stored as variable `BOARD_APP_CLIENT_ID` and secret `BOARD_APP_PRIVATE_KEY`. The README says the token expires after 1 hour, is revoked when the job ends, and can be narrowed with `permission-<name>` inputs ([README at v3.4.0](https://github.com/actions/create-github-app-token/blob/v3.4.0/README.md), read 14 Dec 2026) |
| Cost | Free. GitHub-hosted runners are free for public repositories ([GitHub Docs](https://docs.github.com/en/billing/concepts/product-billing/github-actions), read 14 Dec 2026) |
| Overlap | Built-in project workflows cover only Backlog and Done (our own `docs/guides/github-projects.md`). No overlap with `pr-policy`. It is already the plan in INFRA-14b |
| Risks | The key is a write credential to organisation projects: a stolen key could write to every project in the organisation until revoked. INFRA-14b already limits it (installed on this repository only, Projects permission only, minted in the one job that needs it, skipped for fork PRs). Supply chain: first-party Action, no published advisory ([advisories list](https://github.com/actions/create-github-app-token/security/advisories), read 14 Dec 2026) |
| Pinned form | `uses: actions/create-github-app-token@f418cff399f7aef4c2f0ad47e25ca7a6abbdd6fc # v3.4.0` (SHA resolved from the tag through the API and checked to exist on 14 Dec 2026) |

One more reason it matters: events created with `GITHUB_TOKEN` do not start other workflow runs ([GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), read 14 Dec 2026). A label added by the board job with the App token does start workflows; one added with `GITHUB_TOKEN` does not. Anyone adding a second automation that reacts to labels must remember this.

### Pick 2. `actions/github-script` (extend its use; it is already pinned here)

| Field | Detail |
| --- | --- |
| Publisher, type | `actions`, Action. Verified creator: yes ([Marketplace page](https://github.com/marketplace/actions/github-script), read 14 Dec 2026) |
| Latest release | v9.0.0, 9 Apr 2026 ([release](https://github.com/actions/github-script/releases/tag/v9.0.0), read 14 Dec 2026). `weekly-summary.yml` already uses this exact SHA |
| Stars | 5,074 (14 Dec 2026) |
| Removes (named from the manual-work list) | (a) **Creating issues from story files and the duplicate check**: a workflow reads `docs/stories/<ID>.md`, searches for an open or closed issue titled `<ID>:`, creates it only if none exists. (b) **The weekly audit of promises made in merged PRs**: a scheduled search of merged PR bodies for the follow-up convention, listing any with no linked issue; needs the project to fix what a "promise" looks like in a PR body (unconfirmed: I did not find that convention written down). (c) **The merge-readiness digest**: one read-only summary per open PR of checks, head SHA, and which roles have a comment naming that SHA. It must not use the `verdict:<role>:` wording, must not approve or merge, and `scripts/merge-gate.sh` stays the only gate. (d) **A check that fails twice for the same cause**: on `workflow_run` completed, compare the failing job and test names against the last few runs and report once. (e) **A CODEOWNERS validity check**: `GET /repos/{owner}/{repo}/codeowners/errors`; I called it on 14 Dec 2026 with API version 2026-03-10 and it returned zero errors. (f) **Branch clean-up**: see below |
| Token saving per week | **High.** (a) to (d) are orchestrator tasks done every session today; as workflows they cost no model tokens, and the orchestrator reads a short result instead of running several `gh` calls |
| Permissions it needs | Per workflow, least privilege: read-only digest `contents: read`, `pull-requests: read`, `checks: read`; issue creation adds `issues: write`; branch clean-up adds `contents: write` and runs only on manual start. All with `GITHUB_TOKEN`; no App |
| Cost | Free |
| Overlap | `weekly-summary.yml` and `pr-policy.yml` are written this way already; this extends the pattern |
| Risks | No new third-party code, so no new supply-chain link. The risk is our own scripts: PR text must reach them only through `env:` (the rule INFRA-14a set), and each needs tests like `scripts/pr-policy.mjs`. A digest comment is another line the orchestrator reads, so keep it to one updated comment, not a new one per push |
| Pinned form | `uses: actions/github-script@3a2844b7e9c422d3c10d287c895573f7108da1b3 # v9.0.0` |

On (f): "Automatically delete head branches" is already on for the repository (`delete_branch_on_merge: true`, read through the API on 14 Dec 2026), yet 95 of the 100 remote branches other than `main` belong to pull requests that were merged (the other 5 have open PRs) (my count from the PR list and branch list, 14 Dec 2026). Why the setting did not remove them is **unconfirmed**. A one-off, manually started clean-up that lists them first, then deletes only after Mohsin says yes, is the safe form. Worktrees are on the Mac mini's disk, so no Action can touch them.

On the missed Monday run: GitHub says a scheduled run "can be delayed during periods of high load, especially at the start of every hour", can be dropped under load, and in a public repository is disabled after 60 days without activity ([GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), read 14 Dec 2026). `weekly-summary.yml` is set for `0 8 * * 1`, which is the start of an hour. `gh run list --event schedule` for `codeql.yml` (set for `30 4 * * 1`) also showed no scheduled run on 14 Dec 2026. The cause is **unconfirmed**; moving the minute off `:00` is free and the only fix GitHub's own page suggests. A check at orchestrator session start (is the last summary older than 8 days?) is a second, cheap guard.

### Pick 3. `zizmorcore/zizmor-action`

| Field | Detail |
| --- | --- |
| Publisher, type | `zizmorcore` (the zizmor project), Action. Verified creator: no ([Marketplace page](https://github.com/marketplace/actions/zizmor-action), read 14 Dec 2026) |
| Latest release | v0.9.2, 24 Nov 2026 ([release](https://github.com/zizmorcore/zizmor-action/releases/tag/v0.9.2)). The tool it runs, zizmor, is at v1.33.1, 22 Nov 2026, 7,308 stars |
| Stars | 190 for the Action (14 Dec 2026) |
| Removes | Reviewer attention on workflow files for injection from PR text, over-broad permissions, unpinned actions and dangerous triggers: the class INFRA-14a and INFRA-14c are hand-guarding with their own static tests. "Prevents a class of error": template injection of PR title or branch name into a shell |
| Token saving per week | **Medium.** The security-reviewer reads every workflow diff; a deterministic linter catches the repeat findings before it does, so fewer fix rounds |
| Permissions it needs | With `advanced-security: false`: `permissions: {}` is enough, per the README's table. With the default (`true`) it uploads to the Security tab and needs `security-events: write` ([README at v0.9.2](https://github.com/zizmorcore/zizmor-action/blob/v0.9.2/README.md), read 14 Dec 2026) |
| Cost | Free (MIT) |
| Overlap | CodeQL's `actions` language already scans workflows (our `codeql.yml`), with different rules; INFRA-14c's own checks overlap on the injection allow-list. Use zizmor as a second opinion first; keep 14c's tests |
| Risks | I recommend `advanced-security: false`: INFRA-08's aim is a Security tab that shows only real risks, and a first run of any new linter finds a pile of old findings. Set `version: 1.33.1` explicitly, because the default `latest` floats. Supply chain: the Action installs zizmor from PyPI wheels pinned by hash in a lock file inside the Action (I read `action.sh` at the tag), and its own upload step is SHA-pinned. No published advisory (read 14 Dec 2026). The Action is pre-1.0 |
| Pinned form | `uses: zizmorcore/zizmor-action@1b4550e929643b8b26a62303c6bd64814271a4f1 # v0.9.2` (with `version: 1.33.1`; the lock file `zizmor-1.33.1.txt` exists in the Action at that tag) |

### Pick 4. actionlint (`rhysd/actionlint`), run as a checksum-verified binary

| Field | Detail |
| --- | --- |
| Publisher, type | `rhysd`, a command-line tool, not an Action. The Marketplace search for "actionlint" returns 14 entries, all third-party wrappers and all unverified; the largest are `reviewdog/action-actionlint` (103 stars), `kjanat/actionlint` (75) and `raven-actions/actionlint` (52) (search, read 14 Dec 2026) |
| Latest release | v1.7.12, 30 Mar 2026 ([release](https://github.com/rhysd/actionlint/releases/tag/v1.7.12)), 4,485 stars |
| Removes | The proposed workflow linting. Catches wrong context names and expression types, bad event or `cron` syntax, and shell mistakes in `run:` blocks. It would not have explained the missed Monday run (a valid cron is not a guarantee it fires) |
| Token saving per week | **Low to medium.** Saves the round where an agent writes a bad expression and CI or a reviewer finds it |
| Permissions it needs | `contents: read` |
| Cost | Free (MIT) |
| Overlap | zizmor checks security; actionlint checks correctness. They do not duplicate each other. Same pattern as `secret-scan.yml`'s gitleaks step |
| Risks | A wrapper Action adds a small, unverified publisher between us and a tool that already publishes SHA-256 checksums. The checksum file comes from the same release, so it catches a damaged download, not a compromised release. Renovate will not bump a hand-written checksum line without a custom rule (how the gitleaks pin is bumped today is unconfirmed) |
| Pinned form | Not a `uses:` line. In a `run:` step: download `actionlint_1.7.12_linux_amd64.tar.gz` from the release and check `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8` (SHA-256 from the release's `actionlint_1.7.12_checksums.txt`, read 14 Dec 2026) |

### Pick 5. Docker build trio: `docker/setup-qemu-action`, `docker/setup-buildx-action`, `docker/build-push-action`

| Field | Detail |
| --- | --- |
| Publisher, type | `docker`, three Actions. Verified creator: yes for all three ([build-push](https://github.com/marketplace/actions/build-and-push-docker-images), [setup-buildx](https://github.com/marketplace/actions/docker-setup-buildx), [setup-qemu](https://github.com/marketplace/actions/docker-setup-qemu), read 14 Dec 2026) |
| Latest releases | `setup-qemu-action` v4.4.0 (15 Sep 2026, 606 stars); `setup-buildx-action` v4.4.1 (16 Sep 2026, 1,407 stars); `build-push-action` v7.4.0 (15 Sep 2026, 5,449 stars). Read 14 Dec 2026 |
| Removes | Me running `docker buildx build --platform linux/arm64,linux/amd64` by hand on the Mac mini and reading the output. Prevents the class "builds on arm64 (Mac mini), fails on amd64 (the EU cloud after G4)", or the reverse. Docker's own guide uses exactly these three with `platforms: linux/amd64,linux/arm64` ([Docker Docs](https://docs.docker.com/build/ci/github-actions/multi-platform/), read 14 Dec 2026) |
| Token saving per week | **Medium.** CI proves both architectures on every PR, so agents stop re-running and re-reading local builds |
| Permissions it needs | `contents: read`. Set `push: false` on PRs: no registry login, no credential. `docker/login-action` is only needed when images are published |
| Cost | Free on public repositories. Docker warns that "building multiple platforms on the same runner can significantly extend build times" (same page). Whether a free native arm64 runner is available to this repository is **unconfirmed** |
| Overlap | None today: `verify.yml` builds no images. ADR 0001 and the PRD already require both architectures and a Trivy scan |
| Risks | Build secrets must never be passed as build arguments (they stay in layers). The Actions cache (`type=gha`) shares the repository's cache quota with the pnpm and Turborepo caches. No published advisories (read 14 Dec 2026) |
| Pinned forms | `uses: docker/setup-qemu-action@99012661954931238ded8c8b007157a8430204e1 # v4.4.0` · `uses: docker/setup-buildx-action@f87e5991a6d7451dcb8d9637bfbc97413f497069 # v4.4.1` · `uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0` |

### Pick 6. `actions/upload-artifact`

| Field | Detail |
| --- | --- |
| Publisher, type | `actions`, Action. Verified creator: yes ([Marketplace](https://github.com/marketplace/actions/upload-a-build-artifact), read 14 Dec 2026) |
| Latest release | v7.0.2, 7 Oct 2026; 4,279 stars (14 Dec 2026) |
| Removes | Re-running a failed Playwright or visual test locally just to see it. Playwright's CI guide uploads the HTML report with `if: ${{ !cancelled() }}` and a retention period ([Playwright CI](https://playwright.dev/docs/ci-intro), read 14 Dec 2026). The expected, actual and diff images are also what the product-designer's design check needs from the PR head |
| Token saving per week | **Medium.** An agent or designer opens the diff image instead of reproducing the run |
| Permissions it needs | `contents: read`; the upload needs no extra token scope |
| Cost | Free. Whether artifact storage counts against a quota for this account is **unconfirmed**; set a short `retention-days` |
| Overlap | None. Waiting on the Playwright set-up story (no Playwright config exists yet) |
| Risks | Artifacts on a public repository can be downloaded by anyone. A Playwright trace records network requests and headers, so upload traces only from demo-data runs with test credentials, never from a run that had a real secret. No published advisory |
| Pinned form | `uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2` |

### Pick 7. `actions/dependency-review-action`

| Field | Detail |
| --- | --- |
| Publisher, type | `actions`, Action. Verified creator: yes ([Marketplace](https://github.com/marketplace/actions/dependency-review), read 14 Dec 2026) |
| Latest release | v5.0.1, 17 Nov 2026; 941 stars (14 Dec 2026) |
| Removes | A person or agent reading what a Renovate or agent PR adds to `pnpm-lock.yaml`. It fails the PR when the change *introduces* a vulnerable or wrongly licensed package, so the four old alerts (INFRA-08) never block unrelated PRs. GitHub's dependency graph supports `pnpm-lock.yaml` ([GitHub Docs](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/dependency-graph-supported-package-ecosystems), read 14 Dec 2026) |
| Token saving per week | **Low to medium.** Fewer manual lockfile reads on dependency PRs |
| Permissions it needs | `contents: read`. Leave `comment-summary-in-pr` at `never` (its default) so it needs no `pull-requests: write` ([README at v5.0.1](https://github.com/actions/dependency-review-action/blob/v5.0.1/README.md)) |
| Cost | Free for public repositories (README states the Action works on "public repositories") |
| Overlap | `pnpm audit` and OSV in `verify` already scan the whole tree and fail on high and critical. This adds the diff view and licences; it does not add a second severity opinion if set to `fail-on-severity: high` |
| Risks | Overlap noise if its threshold differs from `verify`'s. Needs the repository's dependency graph on (unconfirmed whether it is on). The `deny-licenses` option is marked deprecated in the README; use `allow-licenses` if licences are checked at all |
| Pinned form | `uses: actions/dependency-review-action@bbc44d14a204704ccc493733616cd1e93a0321ec # v5.0.1` |

### Pick 8. `hadolint/hadolint-action`

| Field | Detail |
| --- | --- |
| Publisher, type | `hadolint` (the Hadolint project), Action. Verified creator: no ([Marketplace](https://github.com/marketplace/actions/hadolint-action), read 14 Dec 2026) |
| Latest release | v3.5.0, 24 Aug 2026; 273 stars (14 Dec 2026) |
| Removes | Reviewing each app's `Dockerfile` by eye for floating base-image tags, missing version pins and wasteful layers. "Prevents a class of error": the floating-tag mistake our own infra rules name as the bad example |
| Token saving per week | **Low to medium.** One lint pass replaces repeated reviewer comments on each new Dockerfile |
| Permissions it needs | `contents: read` |
| Cost | Free |
| Overlap | Trivy scans built images; hadolint lints the Dockerfile text. They do not duplicate each other |
| Risks | Small, unverified publisher. Mitigation: the Action's own Dockerfile starts from `ghcr.io/hadolint/hadolint:v2.15.1-debian@sha256:9a3944b7…` (digest-pinned; I read it at the tag), so the tool itself is fixed by fingerprint. Docker-based Actions run on Linux runners only |
| Pinned form | `uses: hadolint/hadolint-action@06be81baf89a55ffd0e24b8f04a4185738dd3387 # v3.5.0` |

### Pick 9. `release-drafter/release-drafter`

| Field | Detail |
| --- | --- |
| Publisher, type | `release-drafter`, Action. Verified creator: no ([Marketplace](https://github.com/marketplace/actions/release-drafter), read 14 Dec 2026) |
| Latest release | v7.11.0, 14 Nov 2026; 3,957 stars (14 Dec 2026) |
| Removes | Changelog entries written through a docs agent. Eight of the 101 remote branches (including `main`) are named `*changelog*`, each a separate docs PR with its own CI run (branch list, 14 Dec 2026). It drafts GitHub Release notes from merged PR titles; our titles already follow `<ID>: <story title>` (enforced by `pr-policy`) |
| Token saving per week | **Medium.** Removes a docs-agent run, a PR and a review per change; less than the Opus-level picks because the docs agent is cheaper |
| Permissions it needs | `contents: write` (README example), to create or update a **draft** release only ([README at v7.11.0](https://github.com/release-drafter/release-drafter/blob/v7.11.0/README.md), read 14 Dec 2026) |
| Cost | Free |
| Overlap | `CHANGELOG.md` is owned by docs-writer and Release Drafter does not edit it. **Decision for Mohsin:** is the GitHub Releases page the changelog, or must `CHANGELOG.md` stay? GitHub can also generate release notes with no third-party Action: a `.github/release.yml` file groups merged PRs ([GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes)) and `POST /repos/{owner}/{repo}/releases/generate-notes` returns the text ([REST docs](https://docs.github.com/en/rest/releases/releases), read 14 Dec 2026). If the built-in is enough, skip this pick |
| Risks | A write token on a push-to-main workflow, though it can only touch releases. PR labels are needed for grouping and our PRs carry few; without labels all entries fall in one list. Supply chain: no published advisory (read 14 Dec 2026) |
| Pinned form | `uses: release-drafter/release-drafter@d1a19e60e81a7e650d00a7de9277f87e439117ea # v7.11.0` |

### Pick 10. `lycheeverse/lychee-action`

| Field | Detail |
| --- | --- |
| Publisher, type | `lycheeverse`, Action. Verified creator: no ([Marketplace](https://github.com/marketplace/actions/lychee-broken-link-checker), read 14 Dec 2026) |
| Latest release | v2.9.0, 9 Jul 2026; 538 stars (14 Dec 2026). The checker it runs, lychee, is at v0.24.2 (1 May 2026) |
| Removes | Checking by eye that a doc's relative links and heading anchors still point somewhere (PRD, ADRs, stories and guides refer to each other by path). lychee has an `--offline` option ([lychee README](https://github.com/lycheeverse/lychee), read 14 Dec 2026), so it can check internal links only, with no network and none of the flakiness of external sites |
| Token saving per week | **Low.** Saves occasional reviewer fetches; the case is weak, which is why it is last |
| Permissions it needs | `contents: read`. Do not set `issues: write`; the Action can open issues, which this project keeps to the orchestrator |
| Cost | Free |
| Overlap | None |
| Risks | One published low-severity advisory, GHSA-65rg-554r-9j5x, "Arbitrary code injection in composite action", patched in 2.0.2 ([advisory list](https://github.com/lycheeverse/lychee-action/security/advisories), read 14 Dec 2026); v2.9.0 is past that. External link checking would fail PRs for reasons outside the repository, so use offline only |
| Pinned form | `uses: lycheeverse/lychee-action@e7477775783ea5526144ba13e8db5eec57747ce8 # v2.9.0` |

**Release-age check.** ADR 0001 requires dependencies to be at least 7 days old. Every pinned version above is older than that (the youngest, `release-drafter` v7.11.0, is 30 days old; `sticky-pull-request-comment` v4.0.0, 4 days old, is therefore not recommended yet).

**SHA check.** For all pinned forms I resolved the tag to its commit through the REST API (version 2026-03-10) and confirmed each commit exists in the named repository on 14 Dec 2026. Renovate can read and bump the `# vX.Y.Z` comment form.

---

## Part 3. Considered and not recommended

Each line gives the reason once. Stars and installs were read on 14 Dec 2026.

| # | Entry | Type | Why not |
| --- | --- | --- | --- |
| 1 | `anthropics/claude-code-action` (10,309 stars, verified, [Marketplace](https://github.com/marketplace/actions/claude-code-action-official)) | Action | It runs a Claude model inside Actions, so it needs an API key and spends tokens, the opposite of the goal; it also posts review text that could be mistaken for a reviewer verdict. A new paid service needs Mohsin's decision first |
| 2 | CodeRabbit (403,148 installs, verified, [App page](https://github.com/marketplace/coderabbitai)) | App | An external AI reviewer holding organisation access; its comments look like review verdicts; paid tiers from $30 per seat per month (the page also lists a $0 tier; what it includes for public repositories is unconfirmed) |
| 3 | GitGuardian (593,227 installs, verified, [App page](https://github.com/marketplace/gitguardian)) and Snyk (253,335 installs, [App page](https://github.com/marketplace/snyk)) | Apps | Duplicate `secret-scan.yml` (gitleaks), `pnpm audit`, OSV and GitHub's own secret scanning; each is an external service that reads the code |
| 4 | `peter-evans/create-pull-request` (2,886 stars, v8.1.3, [Marketplace](https://github.com/marketplace/actions/create-pull-request)) | Action | Pull requests created with `GITHUB_TOKEN` do not start other workflow runs except `pull_request` opened, synchronize and reopened, which then wait for approval ([GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)); the `verify` check could stay missing and block the PR. Fixing that needs the same App token as pick 1, so wait until 14b exists |
| 5 | `aquasecurity/trivy-action` (1,495 stars, v0.36.0 of 22 Apr 2026, verified, [Marketplace](https://github.com/marketplace/actions/aqua-security-trivy)) | Action | Already required by ADR 0001, so not a new choice. In March 2026 attackers rewrote most of its version tags to point at malicious code for about 12 hours (76 of 77 tags per [Aqua](https://www.aquasec.com/blog/trivy-supply-chain-attack/); [Snyk](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/) counts 75 of 76). That is the case for our full-SHA pin rule. Pin by SHA and have the security-reviewer check the chosen release; I have not audited v0.36.0 (unconfirmed) |
| 6 | `step-security/harden-runner` (1,320 stars, v2.24.0, verified, [Marketplace](https://github.com/marketplace/actions/harden-runner)) | Action | Its free community tier is for public repositories, but its insight links point to the StepSecurity service (`app.stepsecurity.io`) and its Secure Registry is a hosted service ([README](https://github.com/step-security/harden-runner)). That is a new external service, so Mohsin's decision |
| 7 | `ossf/scorecard-action` (438 stars, v2.6.0, verified, [Marketplace](https://github.com/marketplace/actions/ossf-scorecard-action)) | Action | Gives a score but little we can act on beyond zizmor; on a one-person repository it would fill the Security tab with findings such as "code review" and "fuzzing", against INFRA-08's aim. Publishing results sends data to OpenSSF |
| 8 | `actions/stale` (1,744 stars, v11.0.0, verified, [Marketplace](https://github.com/marketplace/actions/close-stale-issues)) and the branch Actions `crs-k/stale-branches` (72 stars), `fpicalausa/remove-stale-branches` (52), `phpdocker-io/github-actions-delete-abandoned-branches` (24) | Actions | `actions/stale` edits and closes issues and PRs, which this project keeps to the orchestrator, and does nothing for branches. The branch Actions are small and unverified; a manually started github-script clean-up (pick 2, item f) does the same with no new publisher |
| 9 | `preactjs/compressed-size-action` (652 stars, 2.10.0, [Marketplace](https://github.com/marketplace/actions/compressed-size-action)) and `marocchino/sticky-pull-request-comment` (666 stars, v4.0.0 of 10 Dec 2026) | Actions | The 60 KB widget budget already fails `verify` (PERF-04); the first adds a base-branch rebuild and a comment on every PR for a trend nobody has asked to read. The second is 4 days old, under our 7-day rule, and a single updated comment is a few lines of github-script |
| 10 | `mszostok/codeowners-validator` (249 stars, last release April 2022, [Marketplace](https://github.com/marketplace/actions/github-codeowners-validator)) | Action | Stale. GitHub's own `GET /repos/{owner}/{repo}/codeowners/errors` does the job (called on 14 Dec 2026: zero errors) and is covered in pick 2, item e |

Also looked at and passed over, one line each: `mikepenz/action-junit-report` (432 stars, v6.7.1; its flaky-test table is not needed because Vitest's reporter does that, see below); `google/osv-scanner-action` (111 stars; duplicates the OSV step in `verify`); `alstr/todo-to-issue-action` (800 stars; it turns `TODO` comments into issues, which collides with the rule that a `TODO` must already carry an issue number); `actions/labeler` (2,522 stars; nothing to label, `pr-policy` adds `security`); `buildpulse/buildpulse-action` from awesome-actions (7 stars; flaky-test tracking through a paid external service); the deployment, publishing and Pages Actions in the top 40 (no deployment target until G4).

### No Action needed (the built-in is enough)

| Need on the list | What does it | Source |
| --- | --- | --- |
| A check that fails twice for the same cause; flaky tests | Vitest's built-in `github-actions` reporter is switched on automatically when `GITHUB_ACTIONS` is true. It writes annotations and a job summary that "highlights flaky tests that required retries". Only if our config lists its own `reporters` do we need to add `github-actions` by hand. For the Playwright side, the built-in `github` reporter gives failure annotations | [Vitest](https://vitest.dev/guide/reporters), [Playwright](https://playwright.dev/docs/test-reporters), read 14 Dec 2026 |
| OpenAPI drift fails CI | Regenerate the document in `verify` and run `git diff --exit-code`. The Marketplace has no maintained OpenAPI-diff Action of note (search "openapi diff": 10 results, the top has 27 stars) | [Marketplace search](https://github.com/marketplace?type=actions&query=openapi%20diff), read 14 Dec 2026 |
| Widget bundle under 60 KB | The budget step already in `verify` (PERF-04) | `verify.yml` header |
| Release notes | GitHub's `.github/release.yml` and the `generate-notes` endpoint (pick 9) | [GitHub Docs](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes) |
| Weekly spend comment | Not solvable from Actions: Prometheus runs on the Mac mini, which Actions cannot reach. Out of reach for every Marketplace entry | Facts given in the brief |
| Stale local worktrees | They live on the Mac mini's disk; only a local script can clean them | Facts given in the brief |

---

## Part 4. Suggested order to adopt them

Order is by what unblocks the next thing, not by rank. Story names below are the ones I could see; I did not find an issue titled INFRA-14f on 14 Dec 2026 (search of open and closed issues), so **what INFRA-14f covers is unconfirmed** and I have not mapped anything to it.

| Step | Pick | Fits an existing story? | Decision or action by Mohsin |
| --- | --- | --- | --- |
| 1 | 4 actionlint, then 3 zizmor | New small story "workflow linting", or added to INFRA-14c (which already tightens workflow rules, but is sized L). zizmor in `advanced-security: false` mode, to keep the Security tab clean | Say yes or no to each. No credentials needed |
| 2 | 1 `create-github-app-token` | **INFRA-14b** (already specified and waiting on this) | Done: Mohsin created the organisation App and added the variable and secret on 13 Dec 2026 (INFRA-14b open question 1, resolved; orchestrator's correction) |
| 3 | 2 `github-script` automations | **New stories**, one per task, smallest first: the CODEOWNERS check and the schedule watchdog (no write access), then the merge-readiness digest and repeat-failure report, then story-to-issue creation, then the promise audit. Branch clean-up last, manual start only | Agree the wording of a "promise" in a PR body before the audit is built; agree the branch clean-up list before any deletion |
| 4 | 5 Docker trio, then 8 hadolint | **INFRA-02** (compose services and images) or its CI follow-up; the PRD already asks for both architectures | None beyond the story |
| 5 | 6 `upload-artifact` | The Playwright set-up story, once it exists (no Playwright config in the repository today; this step waits on it) | None |
| 6 | 7 `dependency-review-action` | New small story. Not part of INFRA-08, which closes the four existing alerts with a pnpm override | Yes or no |
| 7 | 9 `release-drafter` | New story, only after the decision below | Is the GitHub Releases page the changelog, or must `CHANGELOG.md` stay? If `CHANGELOG.md` stays, skip this pick |
| 8 | 10 `lychee-action` | New story, optional, offline mode only | Yes or no |

**Nothing in this list closes the four Dependabot alerts**; that stays INFRA-08.

**Security rule (CLAUDE.md rule 5).** Picks 1, 2 (when it writes), 3 and 9 touch `.github/workflows/**` or credentials, which CODEOWNERS already covers, and pick 1 holds a write credential: those stories should carry the `security` label and the security-reviewer.

### What I could not confirm

- The other sort options of the Marketplace menu (only "Popularity" is visible in the page; a `sort=` address value is ignored).
- Whether Actions storage or artifact quotas limit a free public repository, and whether a free native arm64 runner is available here.
- Why 95 branches of merged PRs remain although "delete head branches" is on, and why neither the Monday `codeql` nor `weekly-summary` schedule fired on 14 Dec 2026.
- Whether the dependency graph is enabled on the repository (pick 7 needs it).
- Whether Trivy action v0.36.0 is clean after the March 2026 compromise.
- What INFRA-14f covers (no such issue found).
- How the gitleaks version pin in `secret-scan.yml` is bumped by Renovate (affects pick 4's upkeep).
- Renovate's verified flag on its Marketplace page (my parse of the page text said no).

### Sources, all read on 14 Dec 2026

- GitHub Marketplace listings and pages: <https://github.com/marketplace?type=actions>, <https://github.com/marketplace?type=apps>, and each page cited above.
- REST API version 2026-03-10, named by the quickstart Mohsin gave (<https://docs.github.com/en/rest/quickstart?apiVersion=2026-03-10>). The quickstart page itself sends no version header in its examples, and the [API versions page](https://docs.github.com/en/rest/about-the-rest-api/api-versions) lists 2026-03-10 as supported and says to select it with the `X-GitHub-Api-Version` header. All repository, release and tag facts above were read through the API with that header.
- <https://github.com/sdras/awesome-actions> (last commit 1 Sep 2024).
- GitHub Docs: [events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows), [automating projects using Actions](https://docs.github.com/en/issues/planning-and-tracking-with-projects/automating-your-project/automating-projects-using-actions), [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [dependency graph ecosystems](https://docs.github.com/en/code-security/supply-chain-security/understanding-your-software-supply-chain/dependency-graph-supported-package-ecosystems), [generated release notes](https://docs.github.com/en/repositories/releasing-projects-on-github/automatically-generated-release-notes), [releases REST](https://docs.github.com/en/rest/releases/releases).
- [Docker multi-platform CI](https://docs.docker.com/build/ci/github-actions/multi-platform/), [Vitest reporters](https://vitest.dev/guide/reporters), [Playwright CI](https://playwright.dev/docs/ci-intro), [Playwright reporters](https://playwright.dev/docs/test-reporters).
- Trivy incident: [Aqua](https://www.aquasec.com/blog/trivy-supply-chain-attack/), [Snyk](https://snyk.io/articles/trivy-github-actions-supply-chain-compromise/).
- Project facts: `.github/workflows/*.yml` on `origin/main`, `docs/adr/0001-tech-stack.md`, `docs/guides/github-projects.md`, issues #263 (INFRA-14b), #270 (14c), #271 (14d), #286 (INFRA-08).
