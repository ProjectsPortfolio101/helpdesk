# Running the build on GitHub: issues, milestones, board and Actions

GitHub is where the backlog lives and where you see progress, from the Mac or the GitHub app on your
phone. The PRD, ADRs and gates stay in `docs/`.

## How it fits together

| GitHub feature | What it holds | Who changes it |
| --- | --- | --- |
| **Issues** | One per story, titled `<ID>: <title>`, body in the story template with the Gherkin from the PRD | Orchestrator creates and refines them at phase start |
| **Milestones** | One per phase, P0 to P6, with a due date. The progress bar is the phase burndown | Already created; you change due dates |
| **Labels** | `story`, phase `P0`-`P6`, `epic:<CODE>` (17), `agent:<owner>` (8), `security`, `blocked`, `needs-mohsin`, `gate`, `weekly-summary`, `dependencies` | Already created; orchestrator applies them. The `pr-policy` check adds `security` itself (see PR checks below) |
| **Project board** "Helpdesk build" | Status per story: Backlog, Ready, In progress, In review, Needs Mohsin, Done | GitHub moves cards on add and merge; the orchestrator moves the rest with `scripts/board.sh` |
| **Pull requests** | One per story; body starts `Closes #<issue>` | Dev agents open them; `scripts/merge-gate.sh` refuses a PR without it |
| **Actions** | `pr-policy` (checks each PR body and title, adds `security`), `secret-scan` (gitleaks), `codeql`, `weekly-summary`, Dependabot; `verify` CI arrives with INFRA-01 | Workflows are CODEOWNERS-protected |

A story's life on the board:

| Status | Moved by | When |
| --- | --- | --- |
| Backlog | GitHub (item added or reopened) | Issue created at phase start, or reopened |
| Ready | Orchestrator, by hand | Definition of Ready ticked in the issue |
| In progress | Board workflow, once the PR is a draft. Before a PR exists, the orchestrator | Delegated to test-engineer (failing tests), then the owner agent |
| In review | Board workflow, when the PR is ready for review | PR marked ready; reviewers running. A PR opened ready goes straight here |
| Needs Mohsin | Board workflow, when the `needs-mohsin` label is added to the issue. Otherwise the orchestrator | Waiting on you: a question, a parked story, or your G2 approval |
| Done | GitHub (PR merged, issue closed) | Merge gate merged the PR |

Your daily check: the **Needs Mohsin** column (or the `needs-mohsin` label) and Monday's **Weekly
summary** issue, which is assigned to you so it notifies your phone.

## Board automation

Some moves happen by themselves. A pull request moves its issue's card to **In progress** (draft)
or **In review** (ready). A `needs-mohsin` label moves the card to **Needs Mohsin**. A pull request
never moves a card out of **Needs Mohsin** or **Done**, and you or the orchestrator still move cards
out of **Needs Mohsin** and to **Ready**. The `blocked` label comes off an issue once every story it
depends on is closed. `scripts/board.sh` remains the manual fallback.

The automation needs a GitHub App credential. For the setup, what the credential can reach, how to
switch the automation off, and what to do when it does nothing, see [Board automation](../ops/board-automation.md).

## One-time setup (about 15 minutes, on github.com)

The milestones and labels already exist. Do these steps once, signed in as **yourself**.

### 1. Create the board

1. Go to <https://github.com/orgs/ProjectsPortfolio101/projects> and click **New project**.
2. Choose the **Board** template, name it `Helpdesk build`, and click **Create project**.
3. Note the number at the end of the URL (`.../projects/2`). If it is not `2`, add
   `export BOARD_NUMBER=<number>` to `~/.zshrc` on the Mac mini.
4. Top right **⋯ → Settings**: set visibility to **Public** if you want it on your portfolio
   (the repo is public), or leave it Private.
5. Still in Settings, **Manage access → Invite collaborators**: add the bot account with **Write**.
6. Link it to the repo: open <https://github.com/ProjectsPortfolio101/helpdesk>, **Projects** tab,
   **Link a project**, pick `Helpdesk build`.

### 2. Status options (spelling matters: `scripts/board.sh` matches them exactly)

In the board, click the **⌄** on any column header, or **⋯ → Settings → Status**. Make the options,
in this order:

`Backlog`, `Ready`, `In progress`, `In review`, `Needs Mohsin`, `Done`

(Rename `Todo` to `Backlog` and `In Progress` to `In progress`; add the other three.)

### 3. Extra fields

**⋯ → Settings → + New field**:

- `Start date`, type **Date**
- `Target date`, type **Date**

The orchestrator fills these with the phase window so the roadmap has bars.

### 4. Built-in automations

**⋯ → Workflows**. Turn on and set:

| Workflow | Setting |
| --- | --- |
| Item added to project | Status: **Backlog** |
| Item reopened | Status: **Backlog** |
| Item closed | Status: **Done** |
| Pull request merged | Status: **Done** |
| Auto-add to project | Repository `helpdesk`, filter `is:issue label:story` (the free plan allows one auto-add workflow) |

Turn **off**: Auto-close issue (only a merge should close a story), Code changes requested, Code
review approved, Pull request linked to issue (pull requests are not on the board; the issue is the
card). Leave Auto-archive off until the first gate so Done stays visible.

### 5. Views

Rename the first view and add two more (**+ New view** next to the tabs). Save each with **Save**.

1. **Board** (layout Board). Column field: Status. Filter: `label:story`. Fields shown: Labels,
   Milestone, Assignees. Optional: **Slice by** Milestone to flip between phases.
2. **By phase** (layout Table). **Group by** Milestone. Fields: Title, Status, Labels, Start date,
   Target date. Sort by Title. This is the phase backlog you reply "go" to.
3. **Roadmap** (layout Roadmap). **Date fields**: Start date and Target date. **Markers**:
   Milestones. Group by Milestone, zoom **Month**.

### 6. Give the bot the project scope (Mac mini)

The orchestrator runs `gh` as the bot. Projects need an extra scope:

```bash
gh auth refresh -h github.com -s project   # complete the browser step signed in as the bot
gh auth status                              # Token scopes should include 'project'
```

Then, after the first story issue exists, test: `scripts/board.sh <issue-number> Backlog`.

### 7. After this PR merges

1. **Actions** tab → `weekly-summary` → **Run workflow** once to see the issue it makes.
2. **Security settings** (repo **Settings**, left sidebar under *Security*, **Advanced Security**):
   - **Dependabot alerts**: Enabled.
   - **Dependabot security updates**: Enabled (opens a PR when a dependency has a known
     vulnerability).
   - **Secret Protection**: secret scanning and **Push protection** both Enabled.
   - **Code scanning → CodeQL analysis**: leave it **not set up**. Do not click "Set up → Default":
     the `codeql` workflow in this repo is the advanced setup, and default setup would replace it.
3. **Make `gitleaks` a required check** (repo **Settings**, left sidebar under *Code and
   automation*, **Rules → Rulesets**):
   1. Click the ruleset named **main**.
   2. Scroll to **Rules** (under "Branch rules") and tick **Require status checks to pass**.
   3. Click **+ Add checks**, type `gitleaks`, and pick the one from **GitHub Actions**.
   4. Leave "Require branches to be up to date before merging" unticked.
   5. Click **Save changes** at the bottom.
   When INFRA-01 lands, repeat steps 1 to 5 for `verify`. The check only appears in the search
   once it has run at least once, which `gitleaks` already has.
4. Restart the orchestrator session on the Mac (`git pull` on `main` first) so it reads the new
   instructions.

## PR checks

Two checks run on every pull request to `main`. Full details, and what to do when one fails, are in
[PR policy check](../ops/pr-policy.md).

- **`pr-policy`** checks the title and the body. It fails a PR that lacks a `Closes #<issue>` line,
  has no scenario table, or still says TODO or TBD. Edit the title or body and the check runs again.
- **`security` label**: the check adds it when the PR changes a security path, such as the database
  policies, sign-in code or inbound webhooks. It never removes the label. The orchestrator still adds
  it by hand where a reviewer judges that personal data is touched.

Not a required check on GitHub yet (Mohsin decides), but the merge gate refuses a story PR while it is red.

## Dependabot pull requests

They come from `dependabot/*` branches, which the merge gate does not merge. Review and merge them
yourself on GitHub once CI is green. INFRA-01 adds the `npm` (pnpm) and `docker` ecosystems to
`.github/dependabot.yml` once `package.json` and Dockerfiles exist.

## On your phone (GitHub app)

- **Home → Projects** (or the repo's Projects tab) shows the board and its views.
- Notifications: you are assigned the weekly summary and requested on `security` PRs.
- Approve G2 PRs from **Pull requests → Files changed → Review → Approve**.
