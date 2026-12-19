# Reset and restart plan

19 Dec 2026 · for Mohsin · nothing on this list has been run yet; every step waits for your yes.

Three parts: **A** what to keep before you delete the old folder, **B** what the old setup changed and
how to undo it, **C** the new way of working, from GitHub setup to the daily loop.

---

## A. Before you delete `~/code/helpdesk`

**What I found.** The folder is 22 GB, and 21 GB of that is 67 leftover agent worktrees
(`.claude/worktrees/`), each with its own copy of the code and packages. The product itself is four
empty starter files: 139 commits went into planning, design and tooling, none into features.

**Everything worth keeping is already safe:**

- The requirements, design system, chat decisions and inbox mock-ups are copied into `baseline/`
  (this folder), which is pushed to GitHub on the branch `claude/project-thread-rkb03f`.
- Everything else from the old work (the full PRD, 16 architecture decision records, the moodboard,
  161 issues) is on GitHub in `ProjectsPortfolio101/helpdesk`.

**Do not delete the old GitHub repo. Archive it instead** (it becomes read-only, keeps every link working,
costs nothing). Click by click:

1. Open https://github.com/ProjectsPortfolio101/helpdesk/settings
2. Under **Repository name**, rename it to `helpdesk-attempt-1` and click **Rename**. (This frees the
   name `helpdesk` for the new repo.)
3. Scroll to **Danger Zone** and click **Archive this repository**, then confirm.

**Two local-only things the folder holds**, which are not on GitHub:

- `.env`: the secrets you typed by hand for the old stack. Nothing in the new plan reuses them. If any
  of them is a real paid key (for example an Anthropic or Postmark key), revoke it on that provider's
  website rather than copying it across.
- `.plan/`: 35 MB of the old orchestrator's working notes. Nothing in it is a requirement; you can let it go.

Once the old repo is archived, you can delete the folder (part B, step B5).

---

## B. What the old setup changed, and how to undo it

You run these yourself, in the macOS **Terminal** app (not inside Claude), because the old settings
stop Claude from changing them. Do them in this order.

### B1. Claude Code user settings (`~/.claude/settings.json`)

The old setup added: sandbox mode with a short list of allowed websites and "no new repositories",
about 40 deny rules, telemetry piped into Prometheus with `phase=P0`, a default model of Sonnet, and an
auto-mode description that is all about the old repo. **These would block the restart**, so this step
comes first.

1. Back up the current file, then open it:

   ```bash
   cp ~/.claude/settings.json ~/.claude/settings.json.old-helpdesk
   ```

   ```bash
   open -e ~/.claude/settings.json
   ```

2. Replace the whole content with this (it keeps your theme, voice, phone notifications, Remote
   Control and Opus at high effort, and drops everything else), then save:

   ```json
   {
     "model": "opus",
     "modelSettings": { "claude-opus-5-5": { "effortLevel": "high" } },
     "enabledPlugins": { "vidiq@synced": false },
     "theme": "dark",
     "voice": { "enabled": true, "mode": "hold" },
     "remoteControlAtStartup": true,
     "agentPushNotifEnabled": true
   }
   ```

3. Remove the old backups the setup left behind:

   ```bash
   rm ~/.claude/settings.json.bak-* ~/.claude/settings.json.before-*
   ```

4. Quit and reopen the Claude app (and any `claude` terminal sessions) so the new settings load.

There is no `~/.claude/settings.local.json`, no `~/.claude/CLAUDE.md`, no MCP servers and no
system-wide managed settings, so nothing else to undo at user level.

### B2. Helper folders the old setup created in your home folder

A "queue runner" and decoy files used to test the sandbox. None are needed.

```bash
rm -rf ~/.helpdesk-queue-runner ~/helpdesk-runner-src ~/.d33-decoy ~/.d33-decoy-file ~/.claude/rm-guard ~/.claude/spares ~/code/helpdesk_v2
```

(`~/code/helpdesk_v2` is an empty folder.)

### B3. The second GitHub login the old setup made

The old setup created a separate GitHub CLI login in `~/.config/gh-mohsin` (used by its bot steps).
Sign it out and remove it:

```bash
GH_CONFIG_DIR=~/.config/gh-mohsin gh auth logout
```

```bash
rm -rf ~/.config/gh-mohsin
```

Then check GitHub for anything else the old setup authorised, and revoke what you do not recognise:

- Personal tokens: https://github.com/settings/tokens and https://github.com/settings/personal-access-tokens
- Apps you authorised: https://github.com/settings/applications
- Apps installed on the organisation: https://github.com/organizations/ProjectsPortfolio101/settings/installations
  (keep **Claude**; remove any app the old setup made for its bot, if one is listed)

### B4. Docker, Prometheus and Grafana

Prometheus and Grafana were not installed on the Mac itself: they ran inside Docker containers
(`otel-lgtm`, plus a `spend-dashboard` and an `alert-reload` helper), alongside Postgres, Valkey,
SeaweedFS, Mailpit, Ollama and a backup container. Removing the Docker stack resets Grafana and
Prometheus completely. Claude Code's link to Prometheus was the telemetry settings, which B1 removed.

1. Open **Docker Desktop** so Docker is running.
2. See what is there:

   ```bash
   docker ps -a && docker volume ls && docker system df
   ```

3. Stop and delete the old stack, its data volumes (database, Grafana, Prometheus, Ollama models) and its images:

   ```bash
   cd ~/code/helpdesk && docker compose down -v --rmi all --remove-orphans
   ```

4. Clear anything left over (unused images, build cache, stopped containers):

   ```bash
   docker system prune -a --volumes
   ```

   It asks you to confirm. This removes every unused Docker item on the Mac, not only the helpdesk ones;
   if you use Docker for nothing else, that is what you want.

5. **The new plan does not need Docker on your Mac.** You can quit Docker Desktop and stop it opening
   at login (Docker Desktop, **Settings**, **General**, untick **Start Docker Desktop when you sign in**),
   or uninstall it.

### B5. Delete the old folder

Only after part A (old repo archived) and B4 (Docker stack removed, because step B4.3 runs inside it):

```bash
rm -rf ~/code/helpdesk
```

That frees about 22 GB.

---

## C. The new way of working

### C1. What went wrong, in one paragraph

The first attempt let the AI design the process, and the process became the product: 12 agents with
lanes, 5 guard hooks, a 373-line merge gate, budget gates, a sandbox and 90 recorded decisions, all
before one screen worked. Matt Pocock's approach is the opposite: **you own a small process, the agent
works in small vertical slices, each slice is demoable, and you only add machinery when real friction
proves you need it.**

### C2. Stack (simple, managed, no servers to look after)

| Need | Choice | Why |
| --- | --- | --- |
| App (agent app, admin, portal, help centre) | **Next.js + TypeScript**, Tailwind and shadcn/ui | Mainstream, the design system was written for it, agents know it best |
| Database, sign-in, files, real-time chat | **Supabase**, EU region (London) | One managed service gives Postgres with row-level security (tenant isolation), email and password sign-in with two-factor, file storage and real-time messages |
| Hosting and preview links | **Vercel** | Every pull request gets its own preview URL automatically; merging to `main` deploys |
| Tests | **Vitest** (unit and API), **Playwright** (browser) | Standard, fast, run in CI |
| Chat widget | A small separate script built in the same repo | Comes with the chat slices |
| Email in and out | **Postmark** | Added at the email slice, not before |
| Background jobs (rules, SLAs, automations) | Decided at the first slice that needs one (Supabase cron or Inngest) | Do not pick infrastructure before a slice needs it |
| AI | **Claude API** | Added at the AI slices |

**Docker:** not on your Mac. Tests that need a database run in GitHub's CI (which uses Docker on
GitHub's machines, invisible to you) and against a free Supabase dev project. Claude does its work in
the cloud (GitHub and claude.ai/code), so your Mac only needs a browser.

**Cost to start: £0.** Supabase and Vercel free tiers cover building and demos. Expect Supabase Pro
(about $25 a month) and Vercel Pro ($20 a month) only when you take real customers.

### C3. Accounts and logins you need

| Account | You have it? | Sign up with | What it is for | Only you can do it |
| --- | --- | --- | --- | --- |
| GitHub (`mhussain101`, org `ProjectsPortfolio101`) | Yes | | Code, issues, pull requests, CI | Approving app installs |
| Claude (claude.ai, Max plan) | Yes | | Claude Code on the web, Claude in GitHub | Connecting GitHub |
| Vercel | Probably not | **Continue with GitHub** | Hosting and preview links | Creating the account, importing the repo |
| Supabase | Probably not | **Continue with GitHub** | Database, sign-in, files, real-time | Creating the account and projects |
| Postmark | Later (email slice) | Email | Sending and receiving email | Account and domain records |
| Anthropic Console (API) | Later (AI slice) | Email | API key for in-app AI | Creating the key |

No passwords or keys go into chat or into the repo. Each service is connected through its own
"Connect GitHub" or integration button, and keys live in Vercel or GitHub's secret settings.

### C4. GitHub setup, step by step

Who does each step is in brackets. "Claude" means me, after your yes, once B1 is done.

1. **Archive the old repo** (you, part A).
2. **Create the new repo** `ProjectsPortfolio101/helpdesk`, public, with a README (Claude). Public
   keeps it a portfolio piece and avoids Vercel's free-plan limits on private organisation repos.
3. **Connect GitHub to Claude** (you, 1 minute): open https://claude.ai/connect-github, click
   **Connect GitHub**, choose **ProjectsPortfolio101**, and give it access to the `helpdesk` repo.
   This lets Claude Code on the web (claude.ai/code) work in the repo and open pull requests.
4. **Install the Claude GitHub App and Action** (Claude runs `/install-github-app`; you click
   **Install** and **Authorize** on the GitHub pages it opens). This adds:
   - the workflow `.github/workflows/claude.yml`, so that writing `@claude` in an issue or pull request
     comment starts Claude, which works on a branch and opens a pull request;
   - a review workflow, so Claude reviews every pull request automatically;
   - one repository secret, `CLAUDE_CODE_OAUTH_TOKEN`, which uses your Claude plan, so no separate API bill.
5. **CI** (Claude): `.github/workflows/ci.yml` runs typecheck, lint, unit and API tests and Playwright on
   every pull request.
6. **Protect `main`** (Claude sets it up; you confirm in https://github.com/ProjectsPortfolio101/helpdesk/settings/rules):
   changes only through pull requests, CI must pass, no force pushes, squash merge only, branches
   deleted after merge. You stay able to merge.
7. **Supabase** (you, 5 minutes): at https://supabase.com click **Start your project**, sign in with
   GitHub, create an organisation, then a project named `helpdesk-dev` in region **London (eu-west-2)**.
   Save the database password in your password manager. Claude does the rest through the integration.
8. **Vercel** (you, 5 minutes): at https://vercel.com click **Sign up**, **Continue with GitHub**, then
   **Add New**, **Project**, import `helpdesk`, and click **Deploy**. Then in the project's
   **Integrations** tab add **Supabase** and pick `helpdesk-dev`; it fills in the keys for you.
   From now on every pull request gets a preview link posted on it, and merging deploys.
9. **Skills** (Claude): install Matt Pocock's skills into the repo itself (`npx skills@latest add
   mattpocock/skills`), so they work in Claude on GitHub and on the web, not only on your Mac. Then run
   `/setup-matt-pocock-skills` (issue tracker: GitHub Issues; labels; docs in `docs/`), and
   `/git-guardrails-claude-code` (stops Claude force-pushing or pushing to `main`; this is the one
   guardrail we start with).

**What "automated" means here, plainly:** you write or approve an issue; you comment `@claude
implement this with /tdd`; Claude builds it on a branch and opens a pull request; CI tests it; Claude
reviews it; Vercel posts a preview link. You click the link, try it, and press **Merge**. Merging
deploys. Your job is to choose the next issue and judge the preview.

### C5. One-off kick-off (the first week)

1. **Shared language and decisions:** `/grill-with-docs`, seeded with `baseline/REQUIREMENTS-BASELINE.md`.
   Claude asks you questions one at a time and writes `CONTEXT.md` (the glossary) and a few short ADRs
   (stack, tenant isolation, chats are not tickets). One sitting, about an hour.
2. **Spec:** `/to-spec` turns the baseline into `docs/spec.md` in Matt's format.
3. **Tickets:** `/to-tickets` cuts the first two or three weeks into thin vertical slices as GitHub
   issues, each with its acceptance scenarios copied from the old PRD, labelled and linked by "blocked by".
   Not the whole product at once: the next chunk only.
4. **First slice, the walking skeleton:** an owner signs up, gets a workspace, sees an empty inbox,
   on a live preview URL, with a test proving one company cannot see another's data.

### C6. The daily loop (do this without asking anyone what is next)

| When | You | Claude |
| --- | --- | --- |
| Start of day, 10 min | Open the project board. Merge any pull request whose preview you are happy with. Take the top issue in **Ready** and comment `@claude implement this with /tdd`. | Builds it: failing test first, then code, then opens a pull request |
| While it works | Nothing. Or groom: read the next 2 issues in **Ready**; if one is unclear, comment what you mean. | |
| Pull request opened | | CI runs; Claude reviews (`/code-review`); Vercel posts a preview link |
| Review, 10 to 20 min | Click the preview. Try the "How to check it" steps written in the issue. If it is right, **Squash and merge**. If not, comment `@claude` with what is wrong, in your own words. | Fixes it on the same pull request |
| End of day | Look at the board: what moved, what is next. | |
| Friday, 30 min | Run `/retro` (what went well, what hurt) and `/to-tickets` for the next chunk. Every two weeks, `/improve-codebase-architecture`. | |

**House rules**

1. **One issue in progress at a time** (two at most, if they touch different screens).
2. **Every issue is a vertical slice you can click** on the preview. No "set up X" issues on their own.
3. **Small:** if Claude cannot finish an issue in one go, the issue was too big. Split it, do not push on.
4. **No new tooling, guardrail, dashboard or agent** unless the Friday retro names a real problem it solves.
5. **A bug is an issue.** Comment `@claude use /diagnosing-bugs` on it.
6. **You decide what; Claude decides how.** If Claude asks a product question, answer it in the issue so
   the answer is recorded where the work is.

### C7. Skills you will actually use

| Skill | When |
| --- | --- |
| `/grill-with-docs` | Before any feature bigger than a day: aligns you and Claude, updates `CONTEXT.md` and ADRs |
| `/to-spec` | Turns a grilled idea into a spec |
| `/to-tickets` | Cuts a spec into vertical-slice GitHub issues |
| `/tdd` | Every implementation: red, green, refactor |
| `/implement` | Implementing one issue end to end |
| `/code-review` | Reviewing a pull request (runs automatically) |
| `/pr` | Writing a clear pull request |
| `/diagnosing-bugs` | Any bug |
| `/triage` | Sorting new issues and ideas into Ready, later or no |
| `/retro` | Friday |
| `/improve-codebase-architecture` | Every two weeks, to stop the code becoming a ball of mud |
| `/git-guardrails-claude-code` | Once, at setup |

### C8. What happens next

1. You do **A** (archive the old repo) and **B1** (settings), and tell me "done". B2 to B5 can wait.
2. I create the new repo and do C4 steps 2, 4, 5, 6 and 9, and stop at the two steps that need your
   clicks (Supabase and Vercel sign-up), with links.
3. We run the kick-off (C5) together, then I start the walking skeleton.
