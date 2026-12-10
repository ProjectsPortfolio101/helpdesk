# Brief for the architect: ARCH-05 (approved by Mohsin, 10 Dec 2026)

Issue #212 (labels security, epic:ARCH, agent:architect) · Branch `adr/ARCH-05-conversations` from `origin/main` · Model: Fable · Budget: about $45

---

ARCH-05, issue #212, branch `adr/ARCH-05-conversations` from `origin/main`.

When you finish, a backend or real-time developer can open `docs/adr/` and `docs/architecture/` on `origin/main` and build every P2 chat story without meeting "a chat is a ticket" anywhere:
- every table, column, event, room and timer is named;
- every rule is stated as a numbered statement a test can check;
- every replaced decision is marked superseded, never left as a second truth.

**The target model.** From the approved PRD on `origin/main` and `origin/plan/P0:docs/planning/chat-redesign-decisions.md`:
- **Conversation.** Its own record, with `tenant_id` and RLS. It starts with the visitor's first message, and no ticket is created.
- **Inbox labels.** "Waiting" (with the queue and when the wait began) or the agent who has the chat.
- **End reasons:**
  - ended by agent;
  - ended by visitor;
  - ended after silence: 5 minutes of visitor silence after an agent message, an admin setting from 1 to 60;
  - visitor left: 10 minutes disconnected;
  - missed: nobody accepted.

  The agent gets a reminder after 2 minutes of an unanswered visitor message.
- **Messages.** They belong to the conversation. They are numbered in order, never duplicated (`client_msg_id`), saved before they are broadcast, and delivered within 500 ms at p95.
- **Tickets from a conversation (CHT-11):**
  - only by hand, and several are allowed;
  - each gets the whole transcript as one read-only internal note;
  - files are shared, not copied, and kept while any side needs them;
  - the link works both ways, the ticket event has source `agent`, and a ticket never turns back into a conversation.
- **Visitor identity:**
  - an anonymous browser ID, and an optional pre-chat form;
  - a typed email produces a suggested match that the agent confirms;
  - only the current conversation is linked; earlier chats from the same browser are counted and linked by hand;
  - a verified identity (portal or IAM-08) links at once;
  - no history in the widget.
- **Rating.** Once per conversation, with three choices and an optional comment of up to 500 characters, credited to the agent who had the chat when it ended.
- **Transcript email.** An admin setting, off by default. At most 3 per address per 24 hours, no internal notes, and none for missed chats.
- **Retention:**
  - an owner setting of 1 to 120 months, default 12, counted from the end;
  - never-linked conversations are deleted after 90 days;
  - ticket copies follow ticket retention;
  - an admin can delete one ended conversation;
  - export and erasure cover conversations, transcript notes and shared files.
- **Events.** `conversation.started`, `agent_joined`, `message_created`, `ended`, `ticket_created` and `rated` go through the outbox. Webhooks send `started`, `ended`, `ticket_created` and `rated` in the Standard Webhooks format, with no message text, rating comment, visitor name or email.
- **API.** A read-only, staff-only `GET /conversations`, `/{id}` and `/{id}/messages`.
- **Inbox (WS-09):**
  - one list of conversations and tickets;
  - the "My groups" scope applies to chats;
  - a colleague can read a chat and add notes but not reply.

  Two questions are still open with Mohsin. Your design must support both answers to the first, and must not rule out the second:
  - whether chats are grouped above tickets or mixed by latest activity;
  - whether an agent may take a waiting chat by hand.

**Deliverables, file by file:**
- **New ADRs superseding 0010, 0012 and 0013** (revise in place only where the change is small). Each has context, the decision, rules as numbered testable statements, failure modes and how each is handled, rejected alternatives, and a "Supersedes" header. The old ADR gets a "Superseded by" line, and nothing is deleted.
- **Amendments:**
  - 0006: conversation events written to the outbox in the same transaction;
  - 0008: conversation resources, Standard Webhooks and event names;
  - 0009: rooms and join rights on the conversation, the read-only colleague, and a cap on open tabs within the 50-room watch limit;
  - 0011: presence, with the pre-chat form optional.
- **`docs/architecture/`:**
  - `data-model.md` (the ER diagram);
  - `chat-message-sequence.md`;
  - `chat-routing-states.md`, as a state diagram including the timers;
  - `design-questions.md`;
  - `repo-structure.md`: the shared inbox instead of a "chats" area, plus CHT-11 to CHT-13, WS-09 and PRV-06. Mohsin approved this map on 9 December, so list every change in the PR;
  - the examples in `templates/fixture.md` and `templates/playwright-spec.md`.
- **Every new table:** `tenant_id`, an RLS policy sketch, and a named cross-tenant leak test. Every column holding a visitor's personal data states its retention and erasure path.
- **The designer's needs.** Answer section 13 of `docs/design/specs/WS/WS-09-shared-inbox/README.md` (on `origin/design/ARCH-03-shared-inbox`) line by line: supported, changed, or refused with a reason.
- **Old groundwork.** The merged groundwork built for chat-as-ticket (migration `0005_chat`, `schema/chat.ts`, `chat.schema.ts`, `widget.schema.ts`) changes only through a new migration in a later story, never by editing a merged migration. List that follow-up work.

**The PR description:**
- It starts with `Closes #212`.
- It has a table whose header contains `| Scenario`, mapping each section-13 need and each affected PRD story to the ADR section that answers it.
- It gives proposed replacement text for PRD sections 14, 15 and 16.
- It has the new G0 questions, grouped "accept together" and "real choices", replacing the superseded ARCH-02b groups.
- It lists open questions for Mohsin, each with options and a recommendation.
- It stays a draft.

**Constraints:**
- Write only under `docs/adr/` and `docs/architecture/`, and never edit the PRD.
- Stay within the stack in ADR 0001.
- Where the PRD and the screens disagree, or a rule cannot be met, write the conflict down; do not choose.
- Commit and push after each ADR or diagram, so an interruption loses at most one. Your worktree is cleaned up automatically, and notes go to `/private/tmp/claude-501/s/998267836340/scratchpad/architect/`.
- Budget about $45. If you're running short, stop, push, and list what remains.
- A security review follows.

**Return:**
1. your forecast of what the security reviewer will challenge;
2. the branch and PR;
3. the ADRs changed or superseded;
4. each section-13 need, marked;
5. the proposed PRD text;
6. open questions;
7. risks to P2.

---

## Story file (issue #212 body, pasted verbatim into the brief)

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
