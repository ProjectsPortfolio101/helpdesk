# Helpdesk: GitHub repo setup guide

Exported from the Claude Doc <https://claude.ai/artifact/VdejSG75QG6bGNmpb4V7hT> on 7 Dec 2026 and
updated for the `ProjectsPortfolio101` organisation. This copy is the source of truth.

How to lay out the GitHub repo for the helpdesk build, where Claude's documents should live so you can reach them from the Mac mini and your phone, and which tab to use on your phone. Written as the frontend, backend, DevOps, QA and security leads in one voice.

## 1. The recommendation in one paragraph

Use **one repository for the whole product** (a monorepo), laid out the way Turborepo recommends: runnable things in `apps/`, shared code and tooling in `packages/`, everything named `@helpdesk/<name>`, with `docs/` as the written source of truth that every agent reads. Put the repo, the agents' bot account and your other portfolio repos in a **free GitHub organisation** (`ProjectsPortfolio101`). The PRD is written and reviewed in the repo under `docs/prd/`, which is its only master copy, so the agents always build from what is merged. On your phone, use the **Code** tab to drive the build and the **Chat** tab (or this project) to think and decide.

## 2. One repo, not one per team

| Option | Verdict | Why |
| --- | --- | --- |
| One monorepo for the product | **Recommended** | The API contract (`packages/api-spec`) generates types used by both frontend and backend, so a change and its callers land in one pull request. Agents see the whole system in one checkout. One CI, one set of guardrails, one place to look. |
| Separate frontend and backend repos | No | Every API change becomes two coordinated PRs, types drift, and each repo needs its own copy of the guardrails. Teams of 2 to 25 people (and agent teams) rarely gain from it. |
| One repo per microservice | No | The product is one deployable API plus one worker. Splitting adds deployment and versioning work with no benefit at this size. |

Frontend lead: the agent app, portal, help centre and widget share components, strings and the generated API client, so they belong next to each other. Backend lead: the domain, rule engine and database code are imported by both the API and the worker, so they are packages, not services. DevOps lead: one Turborepo pipeline caches builds and runs only the tests affected by a change, which keeps CI fast as the repo grows.

## 3. Folder structure

```text
helpdesk/
├── apps/                         # things that run or deploy
│   ├── api/                      # Fastify REST API + Socket.IO
│   ├── worker/                   # BullMQ jobs: email, rules, SLA, webhooks, AI, retention
│   ├── web/                      # Next.js: agent app, admin, portal, help centre
│   └── widget/                   # chat widget (iframe bundle, under 60 KB)
├── packages/                     # shared code, imported by apps
│   ├── api-spec/                 # OpenAPI 3.1 + generated client and validators
│   ├── domain/                   # ticket lifecycle, events, permissions (pure functions)
│   ├── db/                       # Drizzle schema, migrations, RLS policies, seeds
│   ├── rules/                    # views, triggers, automations, macros engine
│   ├── realtime/                 # rooms, sequencing, presence, routing
│   ├── email/                    # provider adapter
│   ├── ai/                       # LLM gateway, redaction, prompts
│   ├── ui/                       # shared React components
│   ├── i18n/                     # externalised strings
│   ├── typescript-config/        # shared tsconfig bases (no root tsconfig)
│   └── eslint-config/            # shared lint rules
├── e2e/                          # Playwright journeys J1-J5 (its own workspace package)
├── evals/                        # AI evaluation set
├── infra/                        # Docker, compose, Cloudflare Tunnel, observability, later cloud
├── scripts/                      # merge-gate.sh, backup and restore, dev helpers
├── docs/                         # written source of truth (section 5)
├── .claude/                      # agents, hooks, settings, budget (Mohsin only)
├── .github/                      # workflows, CODEOWNERS, PR and issue templates
├── CLAUDE.md                     # rules every agent follows
├── README.md                     # what it is, how to run it (portfolio front page)
├── CHANGELOG.md
├── package.json                  # private, turbo scripts, packageManager pinned
├── pnpm-workspace.yaml           # apps/*, packages/*, e2e, evals
├── pnpm-lock.yaml                # committed: reproducible installs and turbo's dependency graph
├── turbo.json
├── docker-compose.yml
├── .env.example                  # placeholders only
└── .gitignore
```

### Why this shape

- **`apps/` versus `packages/`** is Turborepo's own convention: apps run, packages are imported. It tells any developer, recruiter or agent where to look in seconds.
- **Every folder in `apps/` and `packages/` has its own `package.json`** named `@helpdesk/<folder>` (for example `@helpdesk/domain`), exports its entry points with `exports` rather than barrel files, and extends `@helpdesk/typescript-config`. Turborepo advises against nested globs such as `apps/**` and against a root `tsconfig.json`.
- **Folders match agent lanes.** Each agent's allowed paths in `CLAUDE.md` are whole folders, so a change outside a lane shows up immediately in review, and CODEOWNERS can protect sensitive folders (`packages/db`, `packages/ai`, auth and realtime) for gate G2.
- **Domain logic lives in packages, not in apps.** The API and the worker both run triggers and SLA checks, so the logic is written once in `packages/rules` and `packages/domain` and tested without a server.
- **Tests sit next to code** (`*.test.ts`) for unit and integration tests; cross-app journeys live in `e2e/` because they span several apps.
- **`infra/` and `scripts/` are separate from app code** so the G4 move to an EU cloud changes infra, not product code.

### Inside an app (example: `apps/api`)

```text
apps/api/src/
├── routes/<resource>/        # one folder per REST resource: handler, schema, tests
├── auth/                     # sessions, 2FA, account linking (G2 protected)
├── realtime/                 # Socket.IO gateway (realtime-dev)
├── plugins/                  # Fastify plugins: tenant context, rate limits, errors
└── server.ts
```

The frontend follows the Next.js App Router: `apps/web/src/app/(agent)`, `(admin)`, `(portal)`, `help/[locale]` route groups, with feature folders under `src/features/<feature>` and no business rules in components.

## 4. How it fits with your other repos

- **One free GitHub organisation, `ProjectsPortfolio101`,** holds the helpdesk repo, the agents' bot account (as a member with write access) and your other portfolio products (CRM, LMS). Your personal profile stays clean, a product can later be transferred to its own company org if it goes commercial, and permissions are managed in one place.
- **One repo per product, not per layer.** If you later add, say, a marketing site or the V1 Zendesk importer, add them as `apps/marketing` and `apps/importer` in this monorepo. A new repo is only worth it when something has a different owner, release cycle or visibility.
- **A template repo** (`product-template`, marked as a template on GitHub) holding `.github/`, a `CLAUDE.md` skeleton, `.claude/` guardrails, `.gitignore` and `.env.example`. Your next product starts from it and inherits the same guardrails and agent setup. Build it after helpdesk P0 has proved the layout.
- **Your profile README** (`<username>/<username>`) links to the helpdesk repo, the live demo and a short write-up. That is what employers and clients see first.
- **Same conventions everywhere:** kebab-case repo names, `main` as the default branch, the same branch protection, the same PR template, Conventional-style commit messages (`CHT-05: ...` in this repo).

Team disagreement worth knowing: DevOps would put `infra/` in a separate private repo so a public repo never shows infrastructure. Security agrees only if infra held secrets, which it must not. Recommendation: keep `infra/` in the monorepo (no secrets in either case) and revisit at G4 if a cloud provider config needs to stay private.

## 5. Where Claude's documentation should live

The aim: one version of the truth that agents build from, readable on any device.

| Document | Where you write and discuss it | Where the build reads it | On your phone |
| --- | --- | --- | --- |
| PRD, feature map | The repo, `docs/prd/` (the only master copy) | `docs/prd/PRD.md`, `docs/prd/feature-map.md` | GitHub app |
| Discovery answers, research | This project | `docs/research/` | Claude app, GitHub app |
| Architecture decisions | Agents write them | `docs/adr/` | GitHub app |
| Stories, backlog, gates | Orchestrator and you | GitHub Issues and the "Helpdesk build" board; `docs/stories/`, `docs/gates/` | GitHub app |
| Guides, changelog | docs-writer (and this guide) | `docs/guides/`, `CHANGELOG.md` | GitHub app |

**Rule: the repo is the only master copy of the PRD.** There is no Claude Docs copy. PRD changes are made only by a PR that the owner approves: the orchestrator proposes them on `prd/<topic>` branches, and CODEOWNERS requires the owner's approval for `/docs/prd/` and `/docs/research/`. Anything not merged into `docs/` does not exist for the build.

Why this works from anywhere:

- This project is on claude.ai, so it opens in the Claude app on your phone and in the browser on the Mac.
- The repo's `docs/` renders as formatted Markdown in the GitHub mobile app and on github.com, with full history of who changed what.
- Nothing lives only on the Mac mini's disk. If the Mac is off, every document is still on GitHub and claude.ai.

### `docs/` layout

```text
docs/
├── prd/                    # approved PRD and feature map (master copy, changed by approved PR only)
├── research/               # discovery answers, competitor and Zendesk notes, sources
├── adr/                    # 0001-tenancy-rls.md, 0002-event-log.md, ...
├── architecture/           # diagrams (Mermaid in Markdown so they render on GitHub)
├── stories/                # TEMPLATE.md + one file per story
├── backlog/                # README pointing to the GitHub board and milestones
├── gates/                  # G0-G4 checklists and your -SIGNED files
├── guides/                 # this guide, tenant setup, admin guide
├── ops/                    # runbooks: backup, restore, tunnel, cloud move
└── phase.json
```

## 6. Chat tab or Code tab on your phone?

**Both, for different jobs.**

| Job | Use | Why |
| --- | --- | --- |
| Driving the build (start a phase, answer the orchestrator, approve a delegation) | **Code tab, Remote Control** to the session on your Mac mini | The build depends on the Mac: Docker, the database, Prometheus for the budget gate, your signed-in tools. Remote Control drives that session from the phone while the work runs on the Mac. Start it on the Mac with `claude remote-control` (or `/remote-control` in a running session); it sends push notifications when it needs you. |
| Small, self-contained repo tasks when the Mac is off (fix a typo in docs, tweak a PR) | **Code tab, cloud session** on the GitHub repo | Runs in the cloud and keeps going with the phone in your pocket. It loads the repo's `CLAUDE.md` and `.claude/agents`, but it has no local Prometheus, so the budget gate will block delegations; keep cloud sessions to single-agent jobs. |
| Reviewing and approving pull requests (gate G2) | **GitHub app** | Approvals have to come from your own GitHub account. |
| Product thinking, decisions, PRD changes, questions like this one | **This project** (or the Chat tab) | No code runs; the conversation and project memory stay together. PRD changes go into `docs/prd/` through an approved PR, not through this project. |

In short: think and decide here, build through the Code tab, approve in GitHub.

## 7. Setup steps, in order

The step-by-step checklist for this repo is in the root `README.md` ("One-time setup"). In summary:

1. Bootstrap commit to `main` with the build kit and these docs (done once, before `main` is locked).
2. Organisation settings: require 2FA, base member permission Read.
3. Create the bot account and add it to the org with Write access on `helpdesk`.
4. Ruleset on `main`, secret scanning with push protection, Dependabot alerts.
5. Install the GitHub app on your phone and sign in as yourself (not the bot).
6. On the Mac: clone, install tools, sign `gh` in as the bot, start observability, run `claude`, then `/remote-control`, and connect from the Code tab on your phone.
7. Later: create `product-template` from `.github/`, `.claude/` and `CLAUDE.md` once P0 settles the structure.

## Sources

- [Turborepo: Structuring a repository](https://turborepo.dev/docs/crafting-your-repository/structuring-a-repository)
- [Turborepo: Workspaces guide](https://turborepo.dev/docs/guides/workspaces)
- [Claude Code on mobile](https://code.claude.com/docs/en/mobile)
- [Use Claude Code in the cloud](https://code.claude.com/docs/en/claude-code-on-the-web)
