# Brief for the architect: ARCH-05 (draft for Mohsin's approval, 10 Dec 2026)

Issue: to be created after approval (labels `security`, `epic:ARCH`, `agent:architect`) · Branch: `adr/ARCH-05-conversations`, created from `origin/main` · Model: Fable (agent file) · Budget: about $45

---

The foundation you laid in P0 was shaped around a belief that no longer holds: that a chat is a ticket. On 10 December 2026 Mohsin broke that mould. A conversation is now its own object. It:
- is born when a visitor writes;
- is routed to the least busy agent, then the one idle longest;
- shows in the shared inbox as "Waiting" or with the name of the agent who has it;
- ends when the agent ends it, when the visitor ends it, after five minutes of the visitor's silence, or when the visitor leaves;
- is rated once, with three faces;
- is kept for a retention period the owner sets between 1 and 120 months, and deleted after 90 days if it was never linked to a customer;
- becomes one or more tickets only when an agent chooses, each ticket carrying the whole transcript as one read-only internal note.

Your job is to rework the design so that the architecture tells the same story as the PRD before G0 is signed.

The material is already on the table:
- **The contract:** the PRD on `origin/main`, specifically:
  - section 8 (CHT-01 to CHT-13), WS-09 and IAM-08;
  - INT-01, now in the Standard Webhooks format, whose conversation events carry facts but never message text;
  - RPT-01, with the conversation figures in section 19;
  - PRV-01, PRV-02 and PRV-06.
- **The decisions behind it,** with the options not taken: `docs/planning/chat-redesign-decisions.md` on `origin/plan/P0`.
- **The screens that will use your design:** the ARCH-03 package on `origin/design/ARCH-03-shared-inbox`. Its section 13, "What the design needs from the architect", is your requirements list: what data appears together, what updates live and how fast, how lists sort and page, and the 50-room watch limit.

Read it the way a structural engineer reads a floor plan: every row is a load you must carry, or refuse in writing.

Work through the ADRs one by one:
- **Revise or supersede:** 0010 (message sequencing and the outbox split), 0012 (routing) and 0013 (the unverified requester, which the suggested match of CHT-02b replaces). Supersede with a new ADR wherever a revision would bury the change.
- **Amend wherever they assume a chat is a ticket:** 0009 (rooms) and 0011 (presence).
- **Amend for the new events and API:** 0006 (event log and outbox) for conversation events, and 0008 (API contract) for the read-only conversation API and the Standard Webhooks format.

The diagrams carry the same old belief, so revise them in the same pass, as a drift audit of 10 December found:
- `docs/architecture/data-model.md`, where the ER diagram has a ticket "is a live chat";
- `chat-message-sequence.md`, where messages are ticket comments and the ticket row is locked;
- `chat-routing-states.md`, where a ticket is created at chat start, the old `chat.*` event names are used, and the timers are not the 5-minute visitor silence or the 2-minute reminder;
- `design-questions.md`, which has no rating and a merge in place of the suggested match;
- `repo-structure.md`, which has a separate "chats" area in the agent app instead of the shared inbox, and is missing CHT-11 to CHT-13, WS-09 and PRV-06. Mohsin approved this map on 9 December, so say plainly in the PR what changes in it;
- the examples in `templates/fixture.md` and `templates/playwright-spec.md`.

The ARCH-02b group A and B questions in `docs/gates/G0-architecture.md` on `origin/plan/P0` are superseded. Write the new questions this gate needs in your PR description, grouped as those were.

Every new table carries `tenant_id` and an RLS policy, and every story that touches one gets a cross-tenant leak test in its test approach. Anything that stores a visitor's personal data must state its retention and its erasure path explicitly. That includes the browser identifier behind "earlier chats from this browser", the typed email, rating comments and transcript copies.

Hold the light on the open edges:
- Mohsin has not yet decided how chats and tickets share the inbox list: grouped, with chats above tickets, or one list by latest activity. Your query design must support both without rework.
- He has not decided whether an agent may take a waiting chat by hand, so routing must not close that door.

Where the PRD and the screens disagree, or where a requirement cannot be met within the stack in ADR 0001, stop and write the conflict down rather than choose for him.

Finish to this standard:
- **Your lane:** ADRs under `docs/adr/` and diagrams under `docs/architecture/`, nothing else.
- **The PRD:** you never edit it. Write proposed replacement text for PRD sections 14 (data model), 15 (resources) and 16 (real-time) into the PR description, for the orchestrator to raise as a PRD change.
- **Commit and push after each item:** commit and push after each ADR, so that an interruption loses at most one.
- **Drafts and notes:** they go to `/private/tmp/claude-501/s/998267836340/scratchpad/architect/`.
- **The PR:** open a draft PR titled `ARCH-05: Redesign the chat architecture around conversations`. Its body starts with `Closes #<issue>` and carries a table whose header row contains `| Scenario`, mapping each section-13 need and each affected PRD story to the ADR section that answers it. The orchestrator adds the `security` label; the security reviewer will read it.
- **Budget:** spend about $45.

Return, in this order:
1. your forecast of what the security reviewer will challenge;
2. the branch and PR;
3. the ADRs changed or superseded;
4. each section-13 need, marked supported, changed or refused;
5. the proposed PRD text;
6. open questions for Mohsin, each with options and a recommendation;
7. risks to P2.

---

## Story file (the issue body, pasted verbatim into the brief)

Epic: ARCH Architecture and design · Phase: P0 · Priority: MVP · Size: L
Persona: the build team (enabler for Aisha, Tom, Marco and Priya)
Journey step: enabler
PRD refs: section 8 (CHT-01 to CHT-13), WS-09, IAM-08, INT-01, RPT-01, PRV-01, PRV-02, PRV-06, sections 14 to 16 and 19; ADR 0006, 0008 to 0013; ARCH-03 (#207, PR #209, section 13)
Owner agent: architect
Lanes: architect
Security review: yes (RLS, migrations design, personal data, webhooks)

### Story

As the build team, we want the architecture records to describe conversations as their own object, so that the P2 chat stories are built on a design that matches the approved PRD.

### Acceptance criteria

- [ ] ADR 0010, 0012 and 0013 revised or superseded for conversations: storage separate from tickets, links to tickets and the transcript note, end reasons, the silence and reminder timers, ratings, transcript email, retention with the 90-day rule, and the suggested match (checked by: security review).
- [ ] ADR 0006, 0008, 0009 and 0011 amended wherever they assume a chat is a ticket, including conversation events in the outbox, the read-only conversation API and the Standard Webhooks format (checked by: code review).
- [ ] The diagrams and the repository map in `docs/architecture/` (data model, message sequence, routing states, design questions, repo structure, the two templates) match the conversation model (checked by: code review).
- [ ] The new G0 questions are written in the PR description, replacing the superseded ARCH-02b groups (checked by: orchestrator review).
- [ ] Every need in section 13 of the ARCH-03 package is marked supported, changed or refused with a reason; the inbox list supports both the grouped and the mixed order (checked by: orchestrator review).
- [ ] Every new table has `tenant_id`, an RLS policy and a cross-tenant leak test in its test approach (checked by: security review).
- [ ] Proposed replacement text for PRD sections 14, 15 and 16 is in the PR description (checked by: orchestrator review).

### Out of scope

Code, migrations and tests (P2 stories); editing the PRD; visual design.
