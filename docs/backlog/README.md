# Backlog

The backlog lives on GitHub, not in this folder:

- **Board:** the "Helpdesk build" project in the ProjectsPortfolio101 organisation
  (Projects tab of the repo).
- **Per phase:** [milestones](https://github.com/ProjectsPortfolio101/helpdesk/milestones), one per
  phase, P0 to P6. A milestone's progress bar is the phase burndown.
- **Stories:** [issues labelled `story`](https://github.com/ProjectsPortfolio101/helpdesk/issues?q=label%3Astory),
  one per story, titled `<ID>: <title>`.

How it works: `docs/guides/github-projects.md`. The story as built is committed with its code in
`docs/stories/<ID>.md`.

## Action register

Follow-ups agreed in discussion that are not yet stories are kept as
[issues labelled `action`](https://github.com/ProjectsPortfolio101/helpdesk/issues?q=is%3Aissue+is%3Aopen+label%3Aaction),
titled `Action: <what>`. Open means outstanding; the issue count on that link is the number to do.

- `needs-mohsin` on an action means it is Mohsin's to do or decide
  ([open ones](https://github.com/ProjectsPortfolio101/helpdesk/issues?q=is%3Aissue+is%3Aopen+label%3Aaction+label%3Aneeds-mohsin)).
- A phase label (`P0` to `P6`) shows when it is meant to happen; `topic:parked` means later, undated.
- When an action is scheduled, the orchestrator refines it into a story (label `story`, the phase
  milestone, board status Ready) or links it to the story that covers it, then closes the action.
  Done or dropped actions are closed with a one-line comment.
