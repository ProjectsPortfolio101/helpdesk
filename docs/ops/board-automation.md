# Board automation

The `board` workflow moves story cards on the **Helpdesk build** project and clears the `blocked`
label when the stories it waits for are closed. It needs a GitHub App credential to write to the
project. This page covers the one-time setup, what the credential can reach, how to switch the
automation off or revoke the key, what moves by itself, and what to check when nothing happens.

For who moves each Status, see [GitHub projects](../guides/github-projects.md).

## One-time setup

Mohsin does these steps once. The App was created on 13 Dec 2026 and its key was moved on 14 Dec 2026.

1. Create an organisation GitHub App for the `ProjectsPortfolio101` organisation, with these
   permissions:
   - Organisation **Projects**: read and write.
   - Repository **Issues**: read-only.
   - Repository **Pull requests**: read-only.
2. Install the App on the `helpdesk` repository.
3. Add the App's client ID as the repository variable `BOARD_APP_CLIENT_ID`.
4. Generate a private key for the App. Add its full text as the secret `BOARD_APP_PRIVATE_KEY`
   in the GitHub environment `board`.
5. In the `board` environment, limit the deployment branches to `main`. This means only the
   workflow code already on `main` can read the key.
6. Optional: add the repository variables `BOARD_OWNER` and `BOARD_NUMBER` if the project is not
   organisation `ProjectsPortfolio101`, project 2. The defaults are those two values.

Do not paste the private key into an issue, a pull request, a chat or a file in the repository.

## What the key can reach

- The App's organisation **Projects** permission covers every project in the organisation, not only
  **Helpdesk build**. Installing the App on one repository narrows only its repository permissions.
- Only the `board` workflow file and the script on `main` can use the key. A pull request from
  another branch cannot read it.
- The PR job runs only for pull requests from the same repository into `main`. Pull requests from
  forks get no board credential and no board change.

## How to revoke the key

Use this if the key may have leaked.

1. In the organisation, open **Settings**, then **Developer settings**, then **GitHub Apps**.
2. Open the board App.
3. Under **Private keys**, generate a new private key.
4. In the repository, open **Settings**, then **Environments**, then `board`. Store the new key as the
   secret `BOARD_APP_PRIVATE_KEY`.
5. Back in the App settings, under **Private keys**, delete the old key.

An App must keep at least one private key, so make the new one first. A token already made from the
old key stays valid for up to one hour after the key is deleted.

Revoking the key stops the card moves (In progress, In review and Needs Mohsin) until a new key is in
place. It does not stop the removal of the `blocked` label, which uses the workflow's own
`GITHUB_TOKEN`. If `BOARD_APP_CLIENT_ID` is set but the `BOARD_APP_PRIVATE_KEY` secret is missing or its
key has been revoked, the token step fails and the run is red.

## How to switch the automation off

Deleting the repository variable `BOARD_APP_CLIENT_ID` also stops the card moves. The workflow then
skips them and says so in the run log, and still ends green, so no pull request shows a failed check. Add the
variable back to turn them on again. The `blocked` label removal keeps working.

To stop the `blocked` label removal too, disable the `board` workflow. In the repository, open the
**Actions** tab, select the `board` workflow, choose **...**, then **Disable workflow**.

With the automation off, move cards by hand with `scripts/board.sh`.

## What moves automatically

| Event | What changes | Who does it |
| --- | --- | --- |
| Pull request opened, reopened, marked draft or marked ready for review, linked to an issue on the board | The card moves to **In progress** (draft) or **In review** (ready for review) | `board` workflow |
| `needs-mohsin` label added to an issue | The card moves to **Needs Mohsin** | `board` workflow |
| Issue closed, and it has the `story` label | Its label `blocked` is removed from any open issue that names it on a `**Depends on:**` line, but only when every issue on that line is closed | `board` workflow |
| Item added, reopened, closed, or pull request merged | Backlog or Done | GitHub's built-in project workflows |

A pull request event never moves a card out of **Needs Mohsin** or **Done**. It does not move an
issue that carries `needs-mohsin`. A removed `blocked` label does not start any other workflow.

An open or missing dependency keeps `blocked` on the issue. This is deliberate: the label stays
until the work it waits for is really done.

## Troubleshooting

**The log says the board credential is missing.** The repository variable `BOARD_APP_CLIENT_ID` is
unset or empty. The run is green on purpose. Set the variable, then run the workflow again. If
`BOARD_APP_CLIENT_ID` is set but the `BOARD_APP_PRIVATE_KEY` secret is missing or its key has been
revoked, the token step fails and the run is red.

**A card did not move after I opened a pull request.** Check that the pull request is into `main`.
A pull request into any other branch is ignored. Check that the issue is in the **Helpdesk build**
project and that the pull request body has a `Closes #<n>` line.

**A card did not move out of Needs Mohsin.** This is expected. Move it by hand, or with
`scripts/board.sh`.

**The log says `not-on-board`.** The pull request's linked issue is not on the **Helpdesk build**
project. The run ends green. Add the issue to the project, then move the card by hand if needed.
The same entry appears for an issue with the `needs-mohsin` label, where only Done is protected.

**The log says `protected-label`.** A pull request event left the card alone because its issue carries
the `needs-mohsin` label. The run ends green. Move the card by hand if it needs to change.

**The log says `no-linked-issue`.** The pull request body has no `Closes #<n>` line. The run ends
green and no card moves. Add the line to the pull request body.

**The log says `protected-status` with a Status name.** The card is in that Status, which the workflow
does not change. The run ends green. For an issue with the `needs-mohsin` label, the entry can also
appear, because only Done is protected for that label. Move the card by hand if it needs to change.

**The `blocked` label stayed.** One of the issues on the `**Depends on:**` line is still open, or
the closed issue does not carry the `story` label. Check the issue's dependency line.
