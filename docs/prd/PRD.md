# Helpdesk + Live Chat — Product Requirements (MVP)

Dec 6, 2026 · @Mohsin · Revised 7 Dec 2026 after the wireframe review (see section 20, "Wireframe review decisions")

## 1. Summary

We are building a multi-tenant helpdesk and live chat product for global SMBs with 2 to 25 agents. The MVP gives a tenant email, web form and live chat channels feeding one ticket queue, the core Zendesk admin model (groups, organisations, custom fields, views, macros, triggers, automations, one SLA policy), a versioned multilingual knowledge base, and AI assist that drafts and summarises but never sends on its own. It ships in 8 to 12 weeks, built by Claude Code agents, and runs free on a Mac mini with demo data until a signed gate moves it to an EU cloud.

The feature list and tags are in the signed-off [Stage 2 Feature Map](https://claude.ai/artifact/VBmqDGqP4tzKTTAa25Pj7J). This PRD turns its MVP rows into requirements. Requirement IDs (for example `TKT-03`) are stable so a planning agent can map them to epics and tickets.

### Problem

- SMB support teams juggle a shared inbox, a separate chat tool and a wiki. Context is split, nobody owns a conversation, and response times are guessed, not measured.
- Zendesk solves this but is priced and shaped for bigger teams. Its rule engine has well-known sharp edges: hourly automations that miss runs or loop, triggers that silently overwrite each other, data lost when a field is deleted, SLA reports that cannot be audited.
- Every competitor now leads with AI, but SMBs distrust bots that answer customers unsupervised. They want help for their agents first.

### Vision

Zendesk's admin model with the sharp edges removed, live chat that is genuinely real-time, and AI that makes a small team faster without speaking for them. Built privacy-first for UK and EU GDPR from the first commit.

### Goals for the MVP

1. A new tenant goes from signup to a working helpdesk (email connected, widget installed, starter rules live) in under 15 minutes.
2. Every customer message, from any channel, lands as one ticket thread with a full, auditable event history.
3. Live chat delivers messages agent to customer in under 500 ms at the 95th percentile, survives reloads and network drops, and never loses or duplicates a message.
4. The rule engine reproduces Zendesk's triggers, automations, views and macros, and fixes the limits listed in the feature map's design rules.
5. Tenant data is isolated by Postgres row-level security and proven by automated cross-tenant tests.
6. Data subject access, erasure and retention work end to end.

### Non-goals for the MVP

- Billing, plans or seat limits.
- Customer-facing AI agent (first V1 epic).
- Social channels, SMS, voice.
- Native mobile apps.
- Real customer data (demo data only until the cloud gate).

### Success measures

| Measure | Target at MVP sign-off |
| --- | --- |
| Time from signup to first ticket received | Under 15 minutes in a scripted run |
| Chat message latency, agent to customer | p95 under 500 ms on the Mac mini |
| Cross-tenant leak tests | 100% passing, run in CI on every merge |
| Acceptance criteria passing in this PRD | 100% of MVP criteria automated or signed off |
| Accessibility | Zero WCAG 2.2 AA violations in automated scans of all core screens |
| AI draft usefulness | At least 60% of drafts sent with light or no edits in a demo script of 50 tickets |

## 2. Personas

| Persona | Who they are | What they need | What frustrates them today |
| --- | --- | --- | --- |
| **Priya, tenant owner** | Founder or head of ops at a 12-person ecommerce brand in Manchester. Signs up, pays later, owns compliance. | Set up in an afternoon; know the data is safe; see whether support is getting better. | Zendesk setup takes weeks; unclear GDPR position; reports she cannot trust. |
| **Marco, admin** | Support lead at a SaaS company in Lisbon, 8 agents. Builds the rules. | Triggers, automations and views that behave predictably; a way to test them; starter rules that just work. | Rules that loop, overwrite each other or silently skip tickets; no dry run; macro sprawl. |
| **Aisha, agent** | Full-time agent, handles email and chat at once, 40 to 80 tickets a day. | One queue, fast replies, context on the customer, drafts she can trust, chats that never drop. | Tab-switching between tools; colliding with a colleague on the same ticket; retyping the same answers. |
| **Tom, customer (end user)** | Buys from Priya's store; contacts support from his phone. | A quick answer, ideally from an article; if not, a human who already has the context; one thread across email and chat. | Repeating himself; chat that vanishes on reload; no reply for days with no explanation. |
| **Developer at a tenant** | Wires the widget and webhooks into the tenant's own site. | One script tag, signed identity, signed webhooks with clear docs. | Widgets that break the host page; unsigned webhooks; vague event payloads. |

## 3. User journeys

Each journey is an end-to-end test script for the QA agent. Step numbers are referenced from acceptance criteria.

### J1. Owner sets up a tenant (Priya)

1. Signs up with email and password, verifies email, names the workspace and picks a subdomain and timezone.
2. The starter pack is seeded: groups Support and Escalations, four core views, default notification triggers, standard automations, one SLA policy, business hours Mon to Fri 09:00 to 17:30 in the chosen timezone.
3. Enables TOTP 2FA (forced for all agent roles before first ticket access).
4. Connects email by forwarding `support@herdomain` to the tenant's inbound address and verifies the sender domain (SPF and DKIM records shown).
5. Copies the widget script tag into her site and sees the widget live.
6. Invites two agents; they accept, set passwords and enrol 2FA.
7. Sends a test email and a test chat; both appear as tickets within 10 seconds.

### J2. Customer gets help (Tom)

1. Opens the help centre, searches "return label", reads an article, clicks "Not helpful".
2. Opens the web form; as he types the subject, three articles are suggested. None fit; he submits.
3. Receives an email confirmation with the ticket reference.
4. Later opens chat on the store; pre-chat form asks name, email and question; he is placed in the queue and sees his position.
5. An agent joins; they chat; he uploads a photo; the tab reloads mid-chat and the conversation resumes with no lost messages.
6. Agent solves the ticket; Tom asks for the chat transcript by email from the widget (CHT-07).
7. Tom signs up to the portal, sees both tickets, and later links his Google account from Security settings.

### J3. Agent works the queue (Aisha)

1. Logs in with password and TOTP; sets status Online; chat capacity is 3.
2. Opens view "Unassigned in my group", picks a ticket; a colleague opening it sees "Aisha is viewing".
3. Reads the AI summary, asks for a draft, edits it, applies macro "Refund approved" (sees a preview first), sends.
4. A chat is routed to her; she replies, transfers it to Escalations with an internal note mentioning @Marco.
5. Sets another ticket to Pending; the starter automation reminds the customer after 48 business hours and solves it after a further 72 if there is no reply.

### J4. Admin tunes the rules (Marco)

1. Adds a drop-down field "Product area" and a checkbox "VIP".
2. Creates a trigger: if ticket created and organisation tier is Enterprise, set priority High and notify group Escalations.
3. Uses preview-match to see which open tickets an automation would hit before saving.
4. Clones a view, edits columns, shares it with one group.
5. Reviews the audit log for who changed the SLA policy.

### J5. Owner handles a data request (Priya)

1. Receives an erasure request from a customer by email.
2. Searches the customer, runs Export (JSON download) for the record, then Erase.
3. The customer's name, email, messages, attachments and AI logs are redacted across all tickets; tickets remain for reporting with the requester shown as "Erased user"; the action is in the audit log.

## 4. Scope and the MVP cut line

The MVP is the 84 MVP rows of the feature map, grouped into 11 epics below. If the build runs past week 10 with more than 20% of acceptance criteria open, cut in this order and record the cut in the changelog: (1) KB languages, keeping the `locale` column; (2) KB versioning, keeping `updated_at`; (3) Slack notifications; (4) AI sentiment and priority suggestions; (5) collision detection. Nothing in epics TEN, IAM, PRV or the event log may be cut.

| Epic | Code | Build phase | Weeks | Depends on |
| --- | --- | --- | --- | --- |
| Tenancy, identity and access | TEN, IAM | P0 Foundations | 1 to 2 | none |
| Tickets, event log and agent workspace | TKT, WS | P1 Core ticketing | 2 to 4 | TEN, IAM |
| Email, web form and portal | EML, WEB | P1 Core ticketing | 3 to 5 | TKT |
| Live chat | CHT | P2 Real-time | 4 to 7 | TKT, IAM |
| Admin model and rule engine | ADM, RUL | P3 Automation | 5 to 8 | TKT |
| SLAs and business hours | SLA | P3 Automation | 7 to 8 | RUL |
| Knowledge base | KB | P4 Self-service | 7 to 9 | TEN |
| AI assist and LLM gateway | AI | P5 AI | 8 to 10 | TKT, KB |
| Integrations | INT | P6 Hardening | 9 to 10 | RUL |
| Privacy and compliance | PRV | P0 design, P6 build | 1 and 10 to 11 | all |
| Reporting | RPT | P6 Hardening | 10 to 11 | TKT, SLA |

Week 12 is buffer, accessibility fixes, load tests and the MVP sign-off gate.

**Human approval gates (you sign each):** G0 architecture and data model; G1 end of each phase demo; G2 any change touching auth, RLS or personal data; G3 MVP sign-off; G4 move to EU cloud before any real customer data, with DPA, sub-processor list and privacy notice.

## 5. User stories: tenancy, identity and access

Sections 5 to 13 hold the MVP backlog as user stories in the Appendix A template. Each story keeps the requirement ID used elsewhere in this PRD. "Agent" includes admins and the owner unless stated. The orchestrator refines each story just in time before assigning it.

### Epic TEN: Tenancy

#### TEN-01 Create a workspace

**As** Priya, a business owner, **I want** to create a support workspace for my company in one sitting, **so that** my team can start answering customers the same day.

Phase P0 · Size M · Depends on: none · NFR: SEC-03, SEC-08, A11Y-01 · Journey J1.1

```gherkin
Scenario: Owner creates a workspace
  Given I am on the signup page
  When I submit my name, email, a 12+ character password, workspace name, subdomain "acme" and timezone "Europe/London"
  Then a workspace "acme" exists with me as its owner
  And the starter pack is in place
  And I receive a verification email within 1 minute

Scenario Outline: Subdomain is unavailable
  Given the subdomain "<subdomain>" is <state>
  When I submit the signup form with it
  Then I see "Subdomain unavailable"
  And no workspace or user is created
  Examples:
    | subdomain | state    |
    | acme      | taken    |
    | admin     | reserved |
    | www       | reserved |

Scenario: Breached password is refused
  Given a password that appears in the breached-password list
  When I submit the signup form
  Then I see "Choose a different password" and nothing is created

Scenario: Unverified owner is held at verification
  Given I signed up more than 24 hours ago and have not verified my email
  When I log in
  Then I only see the verify-email screen with a resend option
```

**Out of scope:** billing, plan selection, custom domains.

#### TEN-02 Keep each company's data sealed off

**As** Priya, **I want** my customers' data to be impossible for any other company on the platform to see, **so that** I can trust the product with personal data and meet my GDPR duties.

Phase P0 · Size L · Depends on: none · NFR: SEC-01, PRIV-01

```gherkin
Scenario: Another tenant's records are invisible
  Given ticket 42 belongs to tenant A
  And I am signed in as an admin of tenant B
  When I request ticket 42 by its ID through any endpoint
  Then I receive 404 with no data from tenant A

Scenario: Database refuses cross-tenant reads even if the app forgets a filter
  Given a database session scoped to tenant B
  When a query selects all tickets without a tenant filter
  Then only tenant B's tickets are returned

Scenario: A table without a policy cannot ship
  Given a migration adds a tenant-owned table without a row-level security policy
  When CI runs
  Then the build fails naming the table
```

**Rules:**

- [ ] A generated leak test exists for every table and every API route and runs on every merge.

**Agent notes:** Postgres RLS with `app.tenant_id` set per transaction; migration lint in CI.

#### TEN-03 Start with rules that already work

**As** Marco, a support lead setting up a new workspace, **I want** sensible groups, views, notifications and automations already in place, **so that** the helpdesk works from the first ticket without me building every rule.

Phase P3 · Size M · Depends on: RUL-01 to RUL-04, SLA-01 · Journey J1.2

```gherkin
Scenario: Starter pack is seeded
  Given a workspace is created
  When I open the admin area
  Then I see groups Support and Escalations
  And views My open, Unassigned in my group, SLA at risk, Stalled 24h
  And triggers notifying the requester on receipt, public reply and solve, the assignee on assignment and reopen, and the group on group assignment
  And automations Close 96h after solved, Pending reminder after 48 business hours, Auto-solve 72h after reminder, Pre-breach escalation 2h, Unassigned 2h alert
  And one SLA policy and business hours Monday to Friday 09:00 to 17:30 in my timezone

Scenario: Seeded rules behave like my own
  Given the seeded trigger "Notify requester of solved request"
  When I edit or deactivate it
  Then the change takes effect on the next ticket update

Scenario: The close automation cannot be deleted
  Given the seeded automation "Close 96h after solved"
  When I try to delete it
  Then I see "This automation can be edited but not deleted"
```

#### TEN-04 Try the product with realistic demo data

**As** Priya evaluating the product, **I want** to fill my workspace with realistic sample data and remove it later, **so that** I can see reports, views and AI working before real customers arrive.

Phase P1 · Size M · Depends on: TKT-01, KB-02

```gherkin
Scenario: Load demo data
  Given a new workspace with no tickets
  When I choose Load demo data
  Then 200 tickets, 50 customers, 5 organisations and 20 articles in 2 languages appear with realistic histories
  And every generated record is marked as demo

Scenario: Remove demo data
  Given demo data is loaded and I have created 3 real tickets
  When I choose Remove demo data
  Then all demo records are deleted and my 3 tickets remain

Scenario: Agents cannot load demo data
  Given I am signed in as an agent
  When I request to load demo data
  Then I receive 403
```

#### TEN-05 Control who can raise tickets

**As** Priya, **I want** to choose whether anyone, only approved addresses, or only people I add can contact support on any channel, **so that** my B2B helpdesk only takes requests from real customers.

Phase P1 · Size M · Depends on: EML-04, EML-05

```gherkin
Scenario Outline: Access mode decides what happens to an unknown sender
  Given the access mode is <mode>
  And "<sender>" has never contacted us
  When an email from "<sender>" arrives
  Then <outcome>
  Examples:
    | mode       | sender            | outcome                                              |
    | Open       | sam@anywhere.com  | a ticket and a new customer are created              |
    | Restricted | sam@acme.com      | a ticket is created because acme.com is allowlisted  |
    | Restricted | sam@other.com     | the email is suspended with reason "Not allowed"     |
    | Closed     | sam@acme.com      | the email is suspended and no customer is created    |

Scenario: Blocklist beats allowlist
  Given acme.com is allowlisted and bad@acme.com is blocklisted
  When bad@acme.com emails support
  Then the email is suspended with reason "Blocked"

Scenario Outline: Access mode applies to the portal, web form and chat
  Given the access mode is <mode>
  When an unknown visitor using "sam@other.com" <action>
  Then <outcome>
  Examples:
    | mode       | action                         | outcome                                                       |
    | Restricted | creates a portal account       | sign-up is refused with "This email can't open an account"    |
    | Restricted | submits the web form           | the request is suspended with reason "Not allowed"            |
    | Closed     | opens the portal sign-in page  | "Create an account" is not shown                              |
    | Closed     | opens the web form             | they are asked to sign in before the form shows               |
    | Closed     | starts a chat without a signed identity | the pre-chat form is replaced by "Sign in to chat with us" |

Scenario: Only the owner and admins change the mode
  Given I am an agent
  When I try to change the access mode
  Then I receive 403
```

#### TEN-06 Follow a getting-started checklist

**As** Priya, **I want** a checklist of the setup steps with a link to each, **so that** I go from signup to a working helpdesk in under 15 minutes (goal 1).

Phase P1 · Size S · Depends on: TEN-01, IAM-02, IAM-07, EML-01, EML-03 · Journey J1 · Added after the wireframe review

```gherkin
Scenario: Checklist reflects real state
  Given a new workspace
  When I open Admin > Getting started
  Then I see the steps: turn on 2FA, connect support email, verify sending domain, install the chat widget, invite your team, send a test email and chat
  And workspace created and starter rules are already ticked
  And each open step links to the screen that completes it

Scenario: Steps tick themselves
  When the first forwarded email arrives
  Then "Connect support email" is ticked without a manual action

Scenario: Steps for unbuilt channels are hidden
  Given the chat widget has not shipped yet
  Then the widget step is not shown

Scenario: Agents do not see the checklist
  When Aisha opens the admin area
  Then she receives 403
```

**Out of scope:** guided tours, progress emails.

### Epic IAM: Identity and access

#### IAM-01 Sign in securely with email and password

**As** any user, **I want** to sign in with my email and password and reset it if I forget, **so that** I can reach my tickets safely.

Phase P0 · Size M · Depends on: TEN-01 · NFR: SEC-03, SEC-08

```gherkin
Scenario: Successful sign-in
  Given a verified account with password "correct horse battery"
  When I sign in with that email and password
  Then I am signed in with a secure, HTTP-only session cookie
  And an agent session expires after 12 hours idle, a customer session after 30 days

Scenario: Repeated failures are slowed down
  Given 5 failed sign-ins for my account in the last 15 minutes
  When I try again
  Then the attempt is delayed with exponential backoff
  And after 10 failures the account holder is emailed

Scenario: Password reset signs out other devices
  Given I am signed in on two devices
  When I complete a password reset from a third
  Then both other sessions are revoked

Scenario: Unknown email does not reveal accounts
  Given no account exists for "ghost@example.com"
  When I request a password reset for it
  Then I see the same confirmation message as for a real account
```

#### IAM-02 Protect agent accounts with two-factor authentication

**As** Priya, **I want** every agent to use a second factor, **so that** a stolen password cannot expose all our customers' data.

Phase P0 · Size M · Depends on: IAM-01 · NFR: SEC-03

```gherkin
Scenario: Agent must enrol before working
  Given I am an agent without two-factor authentication
  When I sign in
  Then I must scan a QR code, confirm one code and save 10 recovery codes before I can see any ticket

Scenario: Wrong codes lock sign-in
  Given two-factor authentication is on
  When I enter 5 wrong codes
  Then sign-in is locked for 15 minutes

Scenario: Recovery code works once
  Given I sign in with recovery code R1
  When I try R1 again later
  Then it is rejected

Scenario: Regenerate recovery codes
  Given I am signed in with two-factor authentication on
  When I regenerate my recovery codes and confirm my password
  Then 10 new codes are shown once and all old codes stop working
  And the change is written to the audit log

Scenario: An admin resets a lost second factor
  Given Aisha has lost her phone and her recovery codes
  When Marco, an admin, resets her two-factor authentication
  Then all of Aisha's sessions end and she must enrol again at her next sign-in
  And the reset is written to the audit log with Marco as actor

Scenario: Only the owner can reset an admin's or the owner's second factor
  When Marco tries to reset Priya's two-factor authentication
  Then he receives 403
```

#### IAM-03 Link my Google or Apple account for quicker sign-in

**As** Tom, a customer with a portal account, **I want** to link my Google or Apple account from my Security settings, **so that** I can sign in with one tap next time.

Phase P1 · Size L (split IAM-03a Google, IAM-03b Apple) · Depends on: IAM-01, WEB-04

```gherkin
Scenario: Link Google after confirming my password
  Given I am signed in on Security settings
  When I choose Link Google, re-enter my password and approve at Google
  Then Google appears as a linked sign-in method
  And my account email is unchanged
  And I receive an email saying Google was linked

Scenario: Sign in with a linked provider
  Given my Apple account is linked
  When I choose Sign in with Apple on the portal
  Then I am signed in to my existing account

Scenario: Apple private relay email does not replace mine
  Given Apple returns a private relay address
  When I link Apple
  Then the relay address is stored only as the provider email
  And my tickets still match my account email

Scenario: Unlinked provider cannot create an account
  Given no account is linked to my Google identity
  When I choose Sign in with Google
  Then I see "No account linked. Sign in with email and link it from Security settings."
  And no account is created

Scenario: Cannot remove my last way in
  Given Google is my only sign-in method and I have no password
  When I try to unlink Google
  Then I am asked to set a password first

Scenario: Agents cannot link social accounts
  Given I am an agent
  When I call the link endpoint
  Then I receive 403
```

**Agent notes:** OIDC with PKCE; store provider subject and email in `identity_link`; on demo tenants only, log returned claims to a dev table so the team can document what each provider shares.

#### IAM-04 See and end my active sessions

**As** any user, **I want** to see where I am signed in and sign out other devices, **so that** I can shut out a lost laptop or someone using my account.

Phase P1 · Size S · Depends on: IAM-01

```gherkin
Scenario: View sessions
  Given I am signed in on a laptop and a phone
  When I open Sessions
  Then I see both with device, country, created and last-seen times

Scenario: Revoke another session
  When I revoke the phone session
  Then the phone's next request is rejected and it shows the sign-in page

Scenario: Cannot see other users' sessions
  When I request sessions for another user ID
  Then I receive 404
```

#### IAM-05 Give each role exactly the access it needs

**As** Priya, **I want** agents, admins and customers to only be able to do what their role allows, **so that** nobody can change settings or see data they should not.

Phase P0 · Size M · Depends on: TEN-02 · Reference: section 17 matrix

```gherkin
Scenario Outline: Capability checks follow the matrix
  Given I am signed in as a <role>
  When I attempt <capability>
  Then the result is <result>
  Examples:
    | role     | capability                 | result  |
    | agent    | rules.manage               | 403     |
    | admin    | rules.manage               | allowed |
    | admin    | tenant.transfer_ownership  | 403     |
    | end user | ticket.comment.internal    | 403     |
```

**Rules:**

- [ ] Every route declares a named capability; a CI check fails any route without one.

#### IAM-06 Limit which tickets an agent can see

**As** Priya, **I want** to restrict an agent to all tickets, their groups' tickets, or tickets assigned to them, **so that** contractors and specialist teams only see the work meant for them.

Phase P1 · Size M · Depends on: TEN-02, ADM-01

```gherkin
Scenario: Group-scoped agent
  Given Aisha's scope is My groups and she is in Support
  When she lists, searches or opens tickets
  Then she only gets tickets in Support or assigned to her

Scenario: Assigned-only agent
  Given Lee's scope is Assigned to me
  When he lists or searches tickets
  Then he only gets tickets assigned to him

Scenario: Direct link to an out-of-scope ticket
  Given ticket 99 is in Escalations
  When Aisha opens ticket 99 by URL
  Then she sees "Ticket not found"

Scenario: CC does not leak a ticket
  Given Aisha is CC'd on ticket 99 outside her scope
  When ticket 99 is updated
  Then Aisha receives no notification containing its content
  And the assignee sees a warning that a CC is out of scope
```

#### IAM-07 Invite and remove agents

**As** Marco, an admin, **I want** to invite agents by email and deactivate them when they leave, **so that** the team has access exactly while they work here.

Phase P0 · Size M · Depends on: IAM-02

```gherkin
Scenario: Invite an agent
  When I invite aisha@acme.com as an agent in Support
  Then she receives a single-use link valid for 7 days
  And accepting it requires a password and two-factor enrolment

Scenario: Expired invite
  Given an invite sent 8 days ago
  When it is opened
  Then I see "This invite has expired" and can ask an admin to resend

Scenario: Role change ends sessions on demotion
  Given Marco is an admin signed in on two devices
  When Priya changes his role to agent
  Then both of his sessions end and the change is written to the audit log

Scenario: Deactivate an agent
  Given Aisha has 6 open tickets
  When I deactivate her
  Then all her sessions end at once
  And her tickets keep her as assignee but are flagged in Unassigned in my group
```

#### IAM-08 Recognise signed-in shoppers in chat

**As** a developer at a tenant, **I want** to pass a signed identity for logged-in visitors to the chat widget, **so that** customers see their chat history and agents know who they are without a pre-chat form.

Phase P2 · Size M · Depends on: CHT-01

```gherkin
Scenario: Valid signature identifies the visitor
  Given the host page calls identify with id, email, name, an expiry within 10 minutes and a valid HMAC-SHA256 signature
  When the widget opens
  Then the chat is linked to that customer and shows their previous chats

Scenario Outline: Bad identity stays anonymous
  Given identify is called with <problem>
  When the widget opens
  Then the visitor is anonymous and no history is shown
  Examples:
    | problem                  |
    | no signature             |
    | an expired timestamp     |
    | a signature for another email |
```

## 6. User stories: tickets and agent workspace

### Epic TKT: Tickets and event log

#### TKT-01 Track every request as a ticket with a clear lifecycle

**As** Aisha, an agent, **I want** every customer request to be a ticket with a status, priority, type, owner and group, **so that** I always know what needs doing and who is doing it.

Phase P1 · Size L (split TKT-01a model and API, TKT-01b status rules) · Depends on: TEN-02 · Data: `ticket`

```gherkin
Scenario: Assigning a new ticket opens it
  Given ticket 101 is New with no assignee
  When I assign it to myself
  Then its status becomes Open

Scenario: Customer reply reopens a solved ticket
  Given ticket 101 is Solved
  When the requester replies
  Then it becomes Open and its reopen count increases by 1

Scenario: Closed tickets are locked
  Given ticket 101 is Closed
  When the requester replies by email
  Then a new ticket is created and linked as a follow-up of 101
  And an attempt to edit 101 through the API returns 409

Scenario Outline: Due dates belong to tasks only
  Given a ticket of type <type>
  When I set a due date
  Then the result is <result>
  Examples:
    | type     | result   |
    | task     | saved    |
    | question | rejected |
    | incident | rejected |
```

Scenario: Submit with a status
  Given I have written a public reply on ticket 101
  When I choose "Submit as Pending"
  Then the reply and the status change are saved as one update with one history entry

Scenario: Agent creates a ticket for a customer
  When I choose New ticket, enter requester "tom@example.com", a subject and a public comment
  Then a ticket is created with channel "agent" and Tom as requester
  And Tom is emailed the comment
  And a new end user is created first if Tom is unknown and the access mode allows it

**Agent notes:** status set new, open, pending, on-hold, solved, closed; store `status_category` now for V1 custom statuses; ticket `number` is sequential per tenant.

#### TKT-02 See the full history of every change

**As** Marco, an admin, **I want** an unalterable record of who or what changed each ticket and when, **so that** I can explain any outcome and debug my rules.

Phase P1 · Size M · Depends on: TKT-01

```gherkin
Scenario: Every change is recorded with its source
  Given ticket 101 has priority Normal
  When the trigger "VIP priority" sets it to High
  Then the history shows a change from Normal to High with source trigger "VIP priority" and the time

Scenario: History cannot be edited
  Given an event on ticket 101
  When any role, including the owner, tries to update or delete it through the API or database application role
  Then the change is refused

Scenario: Metrics stay in step with events
  Given a solved ticket that the requester reopens
  When the reopen event is written
  Then the ticket's reopen count is updated in the same transaction
```

#### TKT-03 Reply publicly or leave private notes

**As** Aisha, **I want** to choose between a reply the customer sees and a note only my team sees, **so that** I can collaborate openly without exposing internal discussion.

Phase P1 · Size M · Depends on: TKT-01

```gherkin
Scenario: Internal notes never reach the customer
  Given I add an internal note to ticket 101
  When the customer views the ticket in the portal, receives any email, or reads it through the API
  Then the note is not present anywhere

Scenario: Customer comments are always public
  Given I am the requester
  When I comment on ticket 101
  Then the comment is public

Scenario: Mentioning a colleague notifies them
  Given Marco can see ticket 101
  When I write "@Marco can you check?" in an internal note
  Then Marco gets an in-app and email notification linking to the note

Scenario: Mentioning someone out of scope
  Given Lee cannot see ticket 101
  When I mention @Lee
  Then I am warned that Lee cannot see this ticket and Lee is not notified
```

#### TKT-04 Share files safely

**As** Tom, a customer, **I want** to attach photos and documents to my request, **so that** the agent can see the problem without back-and-forth. (Malware scanning protects Priya's team; see the scenarios.)

Phase P1 · Size M · Depends on: TKT-03 · NFR: SEC-07

```gherkin
Scenario: Clean file becomes available
  Given I attach a 3 MB photo
  When the malware scan passes
  Then agents can download it through a link that expires after 5 minutes

Scenario: Infected file is removed
  Given an attachment fails the scan
  When the scan completes
  Then the file is deleted and the comment shows "File removed: failed security scan"

Scenario Outline: Disallowed or oversized files
  When I attach <file>
  Then it is rejected with <message>
  Examples:
    | file               | message                    |
    | setup.exe          | "This file type is not allowed" |
    | a 25 MB video      | "Files must be 20 MB or less" |
    | 11 files at once   | "Attach up to 10 files"    |

Scenario: Another tenant cannot download
  Given an attachment on tenant A's ticket
  When a tenant B user requests its download link
  Then they receive 404
```

#### TKT-05 Keep everyone copied in

**As** Tom, **I want** colleagues I copied on my email to stay in the loop, **so that** we don't have to forward replies to each other.

Phase P1 · Size S · Depends on: EML-02

```gherkin
Scenario: Email CCs become ticket CCs
  Given I email support and CC jo@acme.com
  When the ticket is created
  Then jo@acme.com is a CC and receives every public reply

Scenario: CC respects access mode
  Given access mode is Closed and jo@acme.com is not a known customer
  When I CC jo@acme.com
  Then jo is not added and the agent sees a note explaining why
```

#### TKT-06 Update many tickets at once

**As** Aisha, **I want** to update up to 100 tickets in one go, **so that** I can clear a spam wave or reassign a queue in seconds.

Phase P1 · Size S · Depends on: TKT-02, RUL-03

```gherkin
Scenario: Bulk update writes individual history
  Given I select 30 tickets
  When I set them to group Escalations
  Then each ticket shows its own history entry and triggers run for each

Scenario: Limit
  When I select 101 tickets
  Then I am told the maximum is 100

Scenario: Select beyond one page
  Given a view with 130 matching tickets paged in 50s
  When I select all 50 on the page and choose "Select 50 more matching"
  Then 100 tickets are selected and further selection is refused with the maximum message

Scenario: Out-of-scope tickets are skipped
  Given 2 of my selected tickets are outside my access scope
  When I apply a bulk update
  Then those 2 are skipped and listed in the result
```

#### TKT-07 Mark a duplicate request

**As** Aisha, **I want** to close a duplicate ticket and point to the original, **so that** the customer gets one conversation and our numbers stay honest.

Phase P1 · Size S · Depends on: TKT-01

```gherkin
Scenario: Close as duplicate
  Given tickets 101 and 102 are about the same issue
  When I mark 102 as a duplicate of 101
  Then 102 is Solved with tag duplicate and a link to 101
  And both tickets get an internal note referencing each other

Scenario: Cannot point at itself or a closed ticket
  When I mark 102 as a duplicate of 102, or of a Closed ticket
  Then the action is rejected with a reason
```

**Out of scope:** full merge (V1).

#### TKT-08 Find anything quickly

**As** Aisha, **I want** to search tickets, customers and organisations with simple filters, **so that** I can find past conversations while a customer is waiting.

Phase P1 · Size M · Depends on: TKT-01, IAM-06 · NFR: PERF-07

```gherkin
Scenario: Free-text search
  When I search "refund delayed"
  Then matching tickets, customers and organisations are returned grouped by type

Scenario Outline: Operators filter exactly
  When I search "<query>"
  Then only tickets matching <meaning> are returned
  Examples:
    | query                         | meaning                              |
    | status:open assignee:me       | open tickets assigned to me          |
    | tag:vip created>2026-11-01    | VIP tickets created after 1 Nov 2026 |
    | org:"Acme Ltd" type:incident  | Acme incidents                       |

Scenario: Unknown operator is treated as text
  When I search "colour:red"
  Then it is searched as the words "colour:red"

Scenario: Results respect my scope
  Given my scope is My groups
  When I search
  Then no ticket outside my groups appears
```

**Rules:**

- [ ] Results return in under 500 ms on the seeded 100k-ticket tenant.

### Epic WS: Agent workspace

#### WS-01 Work from a live queue

**As** Aisha, **I want** my ticket lists to update on their own, **so that** I never work from a stale queue or pick up a ticket someone just took.

Phase P1 · Size M · Depends on: RUL-01

```gherkin
Scenario: New ticket appears without reload
  Given I am viewing "Unassigned in my group"
  When a matching ticket is created
  Then it appears in the list within 2 seconds

Scenario: Taken ticket leaves the list
  When a colleague assigns a listed ticket to themselves
  Then it leaves my list within 2 seconds

Scenario: Sorting and paging
  When I sort by any visible column
  Then the list re-orders and pages in 50s
```

#### WS-02 See the whole story on one screen

**As** Aisha, **I want** the conversation, ticket properties and the customer's recent history side by side, **so that** I can answer without hunting for context.

Phase P1 · Size M · Depends on: TKT-01, TKT-02

```gherkin
Scenario: Ticket detail
  When I open ticket 101
  Then I see the conversation, the properties panel, the requester and organisation with their last 5 tickets, and a toggle for full history

Scenario: Accessible layout
  When I navigate ticket 101 using only the keyboard and a screen reader
  Then every panel and control is reachable and labelled
```

**Rules:**

- [ ] Ticket detail is usable within 1 second on the seeded tenant.

#### WS-03 Never send a private note by mistake

**As** Aisha, **I want** the reply box to make it unmistakable whether I am writing to the customer or my team, **so that** I never leak an internal comment.

Phase P1 · Size M · Depends on: TKT-03, RUL-02, KB-08

```gherkin
Scenario: Internal mode is obvious
  When I switch the composer to internal note
  Then the background and button change and the button reads "Add internal note"
  And the change is announced to screen readers

Scenario: Composer remembers my last mode per ticket
  Given I last wrote an internal note on ticket 101
  When I reopen ticket 101
  Then the composer starts in internal mode

Scenario: Markdown preview
  When I write markdown and choose Preview
  Then I see it rendered as the customer will
```

#### WS-04 Avoid working on the same ticket as a colleague

**As** Aisha, **I want** to see when a colleague is viewing or replying to my ticket, **so that** we don't send the customer two different answers.

Phase P2 · Size S · Depends on: real-time layer

```gherkin
Scenario: Viewing indicator
  Given Marco is viewing ticket 101
  When I open it
  Then I see Marco's avatar within 2 seconds

Scenario: Replying warning
  Given Marco is typing a public reply on ticket 101
  When I start a public reply
  Then I see "Marco is replying" with a warning
```

#### WS-05 Control my availability for chats

**As** Aisha, **I want** to set myself Online, Away or Offline and have a limit on simultaneous chats, **so that** I only get chats I can handle well.

Phase P2 · Size S · Depends on: CHT-04

```gherkin
Scenario: Away stops new chats
  Given I am Away
  When a chat arrives
  Then it is not routed to me

Scenario: Idle agents become Away
  Given I am Online and idle for 15 minutes
  Then my status becomes Away

Scenario: Capacity is respected
  Given my chat capacity is 3 and I have 3 active chats
  When another chat arrives
  Then it is not routed to me

Scenario: Only admins change capacity
  When I try to change my own capacity as an agent
  Then I receive 403
```

#### WS-06 Get told about what matters

**As** Aisha, **I want** notifications for assignments, mentions, new chats and SLA breaches, **so that** I react in time even when the tab is in the background.

Phase P2 · Size S · Depends on: real-time layer

```gherkin
Scenario Outline: Notification is delivered
  When <event> happens to me
  Then an in-app notification appears within 2 seconds
  And a browser notification appears if I allowed them and the tab is hidden
  Examples:
    | event             |
    | a ticket is assigned |
    | I am mentioned    |
    | a chat is routed  |
    | my ticket breaches SLA |
```

#### WS-07 Sign my emails consistently

**As** Priya, **I want** a company signature and personal agent signatures added to email replies, **so that** every reply looks professional without agents retyping it.

Phase P1 · Size S · Depends on: EML-03, RUL-06

```gherkin
Scenario: Signature on email replies only
  Given a company signature and my personal signature exist
  When I reply publicly to an email ticket
  Then the email ends with my signature then the company signature
  And chat messages and internal notes have no signature
```

#### WS-08 See and edit a customer or organisation

**As** Aisha, **I want** a page for each customer and organisation with their details and all their tickets and chats, **so that** I can correct their details and see their whole history in one place.

Phase P1 (customer page); organisation page follows ADM-02 in P3 · Size S · Depends on: TKT-01, IAM-06, TKT-08 · Journey J5.2 · Added after the wireframe review

```gherkin
Scenario: Customer page
  When I open Tom's customer page
  Then I see his name, email, organisation, language, tags, linked sign-in providers (read only) and every ticket and chat he requested or was copied on that my scope allows

Scenario: Edit a customer
  When I change Tom's name or language
  Then the change is saved and written to the audit log

Scenario: Privacy actions only for admins
  When Marco, an admin, opens Tom's page
  Then he sees Export data and Erase (PRV-01, PRV-02)
  And when Aisha, an agent, opens it, those actions are not shown

Scenario: Organisation page
  When I open Acme Ltd
  Then I see its domains, tier, tags, notes, members and their tickets
  And as an agent I can edit only the notes

Scenario: Another tenant's customer
  When I open a customer ID from another workspace
  Then I see "Customer not found"
```

**Out of scope:** merging two customer records (V1); changing a customer's email (support-assisted in MVP).

## 7. User stories: email, web form and customer portal

### Epic EML: Email

#### EML-01 Receive support email from our existing address

**As** Priya, **I want** to forward our existing support mailbox into the helpdesk, **so that** customers keep using the address they know.

Phase P1 · Size M · Depends on: TEN-01, INT-02 · Journey J1.4

```gherkin
Scenario: Forwarded email becomes a ticket
  Given support@acme.com forwards to our workspace's inbound address
  When a customer emails support@acme.com
  Then a ticket appears within 10 seconds with channel email
  And the forwarding status shows "Verified"

Scenario: Forged inbound webhook is rejected
  Given a request to the inbound endpoint without a valid provider signature
  When it arrives
  Then it is rejected with 401 and nothing is stored

Scenario: Inbound is acknowledged quickly
  When the provider posts an email
  Then the endpoint responds within 500 ms and processing continues in the background
```

#### EML-02 Keep replies in the right conversation

**As** Tom, **I want** my email replies to land in the same ticket, **so that** I never have to repeat myself.

Phase P1 · Size L (split EML-02a header matching, EML-02b quote stripping) · Depends on: EML-01, EML-03

```gherkin
Scenario: Reply matched by email headers
  Given I received a reply about ticket 101
  When I reply to that email
  Then my reply is added to ticket 101

Scenario: Reply matched by subject reference
  Given my mail client dropped the threading headers
  When I send an email with "[#101]" in the subject from the requester address
  Then it is added to ticket 101

Scenario: Reference from a stranger starts a new ticket
  Given "[#101]" is in the subject but the sender is not the requester or a CC
  When the email arrives
  Then a new ticket is created

Scenario: Quoted history is trimmed
  When my reply includes the previous messages below "Reply above this line"
  Then only my new text shows in the conversation and the original is viewable on request
```

#### EML-03 Send replies that look like they come from us

**As** Priya, **I want** replies to come from our own support address and land in customers' inboxes, **so that** customers trust them and reply to the right place.

Phase P1 · Size M · Depends on: INT-02

```gherkin
Scenario: Reply from verified domain
  Given acme.com has valid SPF and DKIM records
  When Aisha replies publicly to ticket 101
  Then the email is sent from support@acme.com with "[#101]" in the subject and threading headers

Scenario: Fallback sender before verification
  Given our domain is not yet verified
  When an agent replies
  Then the email comes from support@acme.<product-domain>

Scenario: Bounces are visible
  When the provider reports a hard bounce for the requester
  Then the ticket shows "Email bouncing" to agents

Scenario: Domain setup guidance
  When I add the domain acme.com
  Then I see the exact SPF and DKIM records to add and a live check of each
```

#### EML-04 Keep spam and loops out of the queue

**As** Aisha, **I want** spam, auto-replies and mail loops held aside, **so that** my queue only has real customer requests.

Phase P1 · Size M · Depends on: EML-01

```gherkin
Scenario Outline: Suspicious email is suspended
  When an email arrives that <condition>
  Then it goes to Suspended with reason "<reason>" and no ticket is created
  Examples:
    | condition                                   | reason        |
    | fails both SPF and DKIM                     | Failed authentication |
    | comes from a blocklisted address            | Blocked       |
    | has an Auto-Submitted or X-Autoreply header | Automatic reply |
    | is the 21st from one sender in an hour      | Possible mail loop |

Scenario: Recover a suspended email
  Given a suspended email
  When an admin recovers it
  Then it is processed as a normal email

Scenario: Suspended emails expire
  Given a suspended email deleted by an admin
  Then it is permanently removed after 14 days

Scenario: Only admins work the suspended queue
  When Aisha, an agent, opens the suspended emails list
  Then she receives 403
```

#### EML-05 Allow and block senders

**As** Marco, **I want** to allow or block specific addresses and domains, **so that** restricted mode and spam control match our real customers.

Phase P1 · Size S · Depends on: TEN-05

```gherkin
Scenario: Add a blocked domain
  When I block spammy.example
  Then new email from any spammy.example address is suspended as Blocked

Scenario: Invalid entry
  When I add "not a domain"
  Then I see a validation error and nothing is saved
```

### Epic WEB: Web form and customer portal

#### WEB-01 Ask for help from the website

**As** Tom, **I want** a simple form on the help centre to describe my problem and attach files, **so that** I can get help without opening my email client.

Phase P1 · Size M · Depends on: TKT-01, ADM-03

```gherkin
Scenario: Submit the form
  When I enter my email, subject, description and a file and pass the bot check
  Then a ticket is created with channel web and I receive a confirmation email with its reference

Scenario: Required fields
  Given "Order number" is required for customers
  When I submit without it
  Then I see an error next to that field and nothing is created

Scenario: Bots are stopped
  When the bot check fails
  Then the form is not submitted

Scenario: Accessible form
  When I complete the form with a keyboard and screen reader
  Then every field has a label and errors are announced
```

#### WEB-02 Get an answer before I even submit

**As** Tom, **I want** relevant help articles suggested while I describe my problem, **so that** I can solve it myself straight away.

Phase P4 · Size S · Depends on: KB-05

```gherkin
Scenario: Suggestions appear as I type
  Given published articles about returns exist in English
  When I type "how do I return" and pause
  Then up to 3 articles in my language appear within 1 second

Scenario: Deflection is recorded
  When I open a suggestion and leave without submitting for 30 minutes
  Then a deflection is recorded for that article

Scenario: Too little text
  When I have typed fewer than 3 words
  Then no suggestions are shown
```

#### WEB-03 Follow my requests in one place

**As** Tom, **I want** to see all my requests and reply to them online, **so that** I don't have to dig through my email.

Phase P1 · Size M · Depends on: IAM-01, TKT-03

```gherkin
Scenario: My requests list
  Given I am the requester on 2 tickets and CC'd on 1
  When I open My requests
  Then I see all 3 with statuses Open, Awaiting your reply, or Solved
  And New, Open and On-hold show as Open, Pending shows as Awaiting your reply, and Solved and Closed show as Solved

Scenario: Reply to a closed request
  Given my request is Closed
  When I reply from the portal
  Then a new request is created and linked as a follow-up, as for email (TKT-01)

Scenario: Reply from the portal
  When I reply to an open request with an attachment
  Then my reply is added to the ticket and the agent is notified

Scenario: Email link asks me to sign in
  Given I am not signed in
  When I open a ticket link from an email
  Then I can sign in, or create an account for that email after verifying it

Scenario: Other customers' requests stay private
  When I open another customer's ticket URL
  Then I see "Request not found"
```

#### WEB-04 Manage my profile and security

**As** Tom, **I want** to update my name, preferred language and password and manage linked sign-ins, **so that** my account stays accurate and secure.

Phase P1 · Size S · Depends on: IAM-03, IAM-04

```gherkin
Scenario: Change preferred language
  When I set my preferred language to French
  Then help centre articles open in French where a translation is published (KB-04)
  And AI drafts for my tickets are written in French (AI-02)
  And rules can use "requester language is French"
  But the portal interface and system emails stay in English, because the UI is English only at launch

Scenario: Change password requires the current one
  When I change my password without entering my current password
  Then the change is refused
```

#### WEB-05 Create a portal account

**As** Tom, **I want** to create a portal account with my email and a password, **so that** I can follow my requests and later link Google or Apple.

Phase P1 · Size S · Depends on: IAM-01, TEN-05 · NFR: SEC-03, SEC-08 · Journey J2.7 · Added after the wireframe review

```gherkin
Scenario: Create an account
  Given the access mode is Open
  When I submit my name, email "tom@example.com" and a 12+ character password
  Then I receive a verification email within 1 minute
  And after verifying, I see every request where I am the requester or a CC

Scenario: Existing customer record is reused
  Given "tom@example.com" already raised tickets by email
  When I create an account with that email and verify it
  Then the account attaches to my existing customer record and no duplicate is created

Scenario: Unverified accounts see nothing
  Given I have not verified my email
  When I sign in
  Then I only see the verify-email screen with a resend option

Scenario: Breached password is refused
  When I choose a password from the breached-password list
  Then I see "Choose a different password" and nothing is created

Scenario: Existing account does not leak
  Given an account already exists for "tom@example.com"
  When someone tries to sign up with it
  Then they see the same "check your email" message and the owner is emailed a sign-in link instead

Scenario: Access mode
  Given the access mode is Closed
  Then the portal shows no "Create an account" option (TEN-05)
```

**Out of scope:** signing up with Google or Apple (linking only, IAM-03); agent accounts (IAM-07).

## 8. User stories: live chat (CHT)

Phase P2 unless noted. Real-time architecture is in section 16. All chat events go through Socket.IO namespaces scoped by tenant; every message is persisted before it is broadcast.

#### CHT-01 Install the chat widget

**As** Marco, an admin, **I want** to copy one script snippet that loads our branded chat widget, **so that** customers can chat from our website without a developer. Phase P2 · Size M · Depends on: TEN-01, ADM-01 · NFR: PERF-05, SEC-02, SEC-08, A11Y-01, A11Y-02 · Related: PRV-05

```gherkin
Scenario: Admin copies the install snippet
  Given Marco is on Admin > Channels > Chat
  When he copies the install snippet
  Then the snippet contains a single async script tag with the workspace's public widget key
  And no secret or agent token appears in it

Scenario: Widget loads on an allowed domain
  Given the snippet is on a page served from an allowed domain
  When a visitor opens the page
  Then the launcher appears within 1 second of page load on a cable connection
  And the widget bundle is under 60 KB gzipped

Scenario: Widget refuses a domain not on the allow list
  Given the allow list contains only "shop.example.com"
  When the snippet is loaded from "evil.example.net"
  Then the widget does not render and the API rejects the session with 403

Scenario: Widget sets no cookies
  When a visitor loads the widget
  Then no cookies are set and the visitor token lives in localStorage only

Scenario: Branding applies
  Given Marco set the brand colour and greeting text
  When a visitor opens the widget
  Then the launcher and header use that colour and the greeting shows
  And text keeps at least 4.5:1 contrast or the admin sees a contrast warning
```

**Rules:** keyboard operable and screen-reader labelled (WCAG 2.2 AA); widget runs in an iframe so host-page CSS cannot leak in. **Out of scope:** mobile SDKs, proactive chat triggers (V1).

#### CHT-02 Start a chat with a pre-chat form

**As** Tom, a customer, **I want** to give my name, email and question before chatting, **so that** the agent knows who I am and I don't repeat myself. Phase P2 · Size S · Depends on: CHT-01 · NFR: PRIV-01

```gherkin
Scenario: Visitor starts a chat
  Given the pre-chat form requires name, email and message
  When Tom submits valid values
  Then a chat ticket is created with channel "chat" and Tom as requester
  And Tom's first message appears in the transcript

Scenario Outline: Validation errors
  When Tom submits with <field> set to <value>
  Then he sees "<error>" next to the field and no ticket is created
  Examples:
    | field   | value     | error                     |
    | email   | not-email | Enter a valid email       |
    | message | (blank)   | Tell us how we can help   |

Scenario: Returning customer is matched
  Given a user with email "tom@example.com" exists in the workspace
  When Tom starts a chat with that email
  Then the chat is linked to the existing user and not a duplicate
  But the chat does not grant access to Tom's other tickets until he signs in
```

**Rules:** the privacy notice link is shown on the form; consent text is admin-editable.

#### CHT-03 Resume my chat after a page change

**As** Tom, a customer, **I want** my conversation to continue when I move between pages or reload, **so that** I don't lose my place. Size M · Depends on: CHT-02 · NFR: SEC-08

```gherkin
Scenario: Reload keeps the chat
  Given Tom has an open chat
  When he reloads the page
  Then the widget reopens with the full transcript within 2 seconds

Scenario: Visitor token expires
  Given Tom's visitor token is older than 24 hours
  When he opens the widget
  Then a new chat starts and the old transcript is not shown

Scenario: Token from another workspace is refused
  Given a visitor token issued by workspace A
  When it is presented to workspace B's widget
  Then the connection is rejected with 403 and nothing from either workspace is returned
```

**Agent notes:** visitor token = signed JWT, 24 h, bound to tenant\_id and chat\_id; rotate on resume.

#### CHT-04 Route a new chat to an available agent

**As** Aisha, an agent, **I want** new chats offered to me when I'm online and have capacity, **so that** customers get a fast first reply without me watching a queue. Size L · Depends on: CHT-02, WS-05 · NFR: PERF-03

```gherkin
Scenario: Chat is offered to an available agent
  Given Aisha is "Online" in the Support group with 1 of 3 chat slots used
  When a new chat arrives for the Support group
  Then Aisha is offered the chat with a sound and a visual alert

Scenario: Agent accepts
  When Aisha accepts the offer within 30 seconds
  Then the chat is assigned to her and the visitor sees "Aisha joined the chat"

Scenario: Offer times out
  Given no agent accepts within 30 seconds
  Then the chat is offered to the next available agent in the group

Scenario: Agent declines
  When Aisha declines the offer
  Then it is offered to the next available agent at once and the decline is counted for reporting

Scenario: Nobody is available
  Given no agent in the group is online with free capacity
  When a chat waits in the queue for 5 minutes
  Then the visitor is offered to leave a message and the chat becomes an email-follow-up ticket

Scenario: Queue position is shown
  Given 2 chats are ahead of Tom
  Then Tom sees "You are number 3 in the queue"
```

**Rules:** capacity per agent set by admin (default 3); "Away" agents receive no offers; routing is least-busy then longest-idle. **Out of scope:** skills-based routing (V1).

#### CHT-05 Exchange messages in real time

**As** Aisha, an agent, **I want** messages to arrive instantly and in order with typing indicators, **so that** the chat feels like a conversation. Size L · Depends on: CHT-04 · NFR: PERF-03, OBS-02

```gherkin
Scenario: Message delivery
  When Tom sends a message
  Then Aisha sees it within 500 ms at p95 under the load profile in QA-04
  And it is persisted before it is broadcast

Scenario: Duplicate send is ignored
  Given the client resends a message with the same client_message_id
  Then only one message is stored and shown

Scenario: Ordering
  When Tom sends three messages quickly
  Then both sides show them in the server sequence order

Scenario: Typing indicator
  When Aisha is typing
  Then Tom sees "Aisha is typing" within 1 second and it disappears 5 seconds after she stops

Scenario: Cross-tenant isolation
  Given an agent of workspace B
  When they subscribe to a room of workspace A
  Then the subscription is refused and an audit event is written
```

**Rules:** per-chat monotonic sequence number; at-least-once delivery with idempotency key; messages over 10,000 characters rejected.

#### CHT-06 Send files in chat

**As** Tom, a customer, **I want** to send a screenshot during the chat, **so that** I can show the agent the problem. Size M · Depends on: CHT-05, TKT-04 · NFR: SEC-06, SEC-07

```gherkin
Scenario: Upload an image
  When Tom attaches a 2 MB PNG
  Then it uploads, shows a thumbnail to both sides and is stored on the ticket

Scenario Outline: Rejected files
  When Tom attaches <file>
  Then he sees "<error>" and nothing is stored
  Examples:
    | file              | error                         |
    | a 30 MB video     | Files must be 20 MB or less   |
    | an .exe file      | This file type is not allowed |

Scenario: Malware scan
  Given an uploaded file fails the malware scan
  Then it is quarantined and the agent sees "File blocked"
```

#### CHT-07 Transfer or end a chat

**As** Aisha, an agent, **I want** to transfer a chat to a colleague or group, or end it, **so that** the right person helps and finished chats leave my queue. Size M · Depends on: CHT-05

```gherkin
Scenario: Transfer to a group
  When Aisha transfers the chat to the Billing group with an internal note
  Then the chat is re-offered to Billing and the note is visible only to agents
  And Tom sees "You're being connected to another agent"

Scenario: End a chat
  When Aisha ends the chat
  Then the transcript is saved to the ticket, the ticket status becomes Solved unless she picks another status
  And Tom can request an email copy of the transcript; it is never sent unless he asks

Scenario: Visitor leaves
  Given Tom closes the tab and does not return within 10 minutes
  Then the chat ends with reason "visitor left" and the ticket stays Open for follow-up
```

#### CHT-08 Leave a message when the team is offline

**As** Tom, a customer, **I want** to leave a message when nobody is online, **so that** I still get an answer by email. Size S · Depends on: CHT-02, EML-02

```gherkin
Scenario: Outside business hours
  Given the workspace is outside its business hours
  When Tom opens the widget
  Then he sees the offline form and the expected reply time

Scenario: Offline message creates a ticket
  When Tom submits the offline form
  Then a ticket is created with channel "chat_offline" and Tom gets an email acknowledgement
  And agent replies go to Tom by email
```

#### CHT-09 Work chats in the agent workspace

**As** Aisha, an agent, **I want** my active chats in a panel beside the ticket context, **so that** I can handle several chats with the customer's history in view. Size M · Depends on: CHT-05, WS-02

```gherkin
Scenario: Chat panel
  Given Aisha has 2 active chats
  Then she sees both as tabs with unread counts
  And each tab shows the requester's previous tickets and the page URL they are on

Scenario: Macros and KB in chat
  When Aisha applies a macro or inserts a KB article link
  Then the text is placed in the chat composer for her to edit before sending

Scenario: Status control
  When Aisha sets her status to "Away"
  Then she receives no new offers and her active chats stay with her
```

#### CHT-10 Recover from a lost connection

**As** Aisha, an agent, **I want** chats to reconnect on their own after a network blip, **so that** neither side loses messages. Size M · Depends on: CHT-05 · NFR: PERF-03, OBS-02, OPS-03

```gherkin
Scenario: Short drop
  Given Aisha's connection drops for 20 seconds
  When it reconnects
  Then missed messages are replayed from the last acknowledged sequence number without duplicates

Scenario: Agent gone for 2 minutes
  Given Aisha has been disconnected for 2 minutes
  Then her chats are re-queued to the group and Tom sees "Finding another agent"

Scenario: Visitor gone for 10 minutes
  Given Tom has been disconnected for 10 minutes
  Then the chat ends with reason "visitor left", the same reason as CHT-07

Scenario: Server restart
  Given the API process restarts during a chat
  Then both clients reconnect and no persisted message is lost
```

**Agent notes:** Socket.IO Redis adapter; sticky sessions not required because state lives in Redis and Postgres.

## 9. User stories: admin model and rule engine (ADM, RUL)

Epic phase P3. Stories marked "pulled forward" are built in P1 because ticketing stories depend on them. Personas: Marco (admin), Aisha (agent), Priya (owner).

### Admin model (ADM)

#### ADM-01 Organise agents into groups

**As** Marco, an admin, **I want** to put agents into groups such as Billing and Tech, **so that** tickets and chats reach the team that can solve them. Phase P1 (pulled forward) · Size S · Depends on: IAM-05 · Journey J1.2

```gherkin
Scenario: Create a group
  When Marco creates the group "Billing" and adds Aisha
  Then Billing appears in group pickers, views and rule conditions

Scenario: Agent must keep a group
  Given Aisha belongs only to Billing
  When Marco removes her from Billing
  Then the change is refused with "Every agent must be in at least one group"

Scenario: Delete a group with open tickets
  Given Billing has 12 open tickets
  When Marco deletes Billing and chooses Support as the target group
  Then the 12 tickets move to Support with an event whose source is "admin"
  And Billing no longer appears in pickers

Scenario: Agents cannot manage groups
  When Aisha calls the group API to create a group
  Then the API returns 403
```

#### ADM-02 Recognise customers' organisations

**As** Marco, an admin, **I want** customers grouped into organisations by email domain, with tags and a tier, **so that** agents see who a customer works for and rules can treat premium customers differently. Phase P3 · Size M · Depends on: TKT-01

```gherkin
Scenario: Domain mapping
  Given organisation Acme has domain "acme.com"
  When a new end user with email "jo@acme.com" is created
  Then Jo joins Acme

Scenario: Tags and tier copy to new tickets
  Given Acme has tag "vip" and tier "Premium"
  When Jo creates a ticket
  Then the ticket has tag "vip" and organisation tier "Premium"

Scenario: Old tickets are not rewritten
  Given Jo has an existing ticket from when Acme was "Standard"
  When Marco changes Acme's tier to "Enterprise"
  Then the existing ticket keeps "Standard"

Scenario: Duplicate domain
  When Marco adds "acme.com" to a second organisation
  Then he sees "acme.com already belongs to Acme" and nothing is saved
```

**Rules:** tier is a drop-down seeded with Standard, Premium, Enterprise.

#### ADM-03 Capture structured data with custom ticket fields

**As** Marco, an admin, **I want** to add custom fields such as order number or product, **so that** we capture the data we need for routing and reporting instead of abusing tags. Phase P1 (pulled forward) · Size L (split ADM-03a field types and storage, ADM-03b archive and restore) · Depends on: TKT-01

```gherkin
Scenario Outline: Create a field of each type
  When Marco creates a <type> field "<title>"
  Then it shows on the ticket form and stores values as a typed value, never as tags
  Examples:
    | type         | title          |
    | text         | Order number   |
    | drop-down    | Product        |
    | multi-select | Affected areas |
    | checkbox     | Refund issued  |
    | integer      | Seats          |
    | decimal      | Order value    |
    | date         | Renewal date   |
    | regex        | VAT number     |

Scenario: Field settings
  When Marco creates a field
  Then he can set agent title and description, end-user title and description, visible to end users, editable by end users, required to solve and required on submit

Scenario: Required to solve
  Given "Product" is required to solve and is blank
  When Aisha sets the ticket to Solved
  Then the save is refused and the Product field is highlighted

Scenario: Delete archives the field
  Given tickets have values for "Product"
  When Marco deletes the field and confirms
  Then it disappears from forms but existing values stay on tickets, in search and in exports
  And Marco can restore it

Scenario: Drop-down option keys are stable
  When Marco renames the option "Basic plan" to "Starter plan"
  Then tickets and rules that used that option keep working
```

**Agent notes:** `ticket_field_values` with typed columns; rule conditions use `field:<key>`.

#### ADM-04 Arrange the ticket form

**As** Marco, an admin, **I want** to choose which fields appear on the ticket form and in what order, **so that** agents and customers see a short, relevant form. Phase P3 · Size S · Depends on: ADM-03

```gherkin
Scenario: Reorder fields
  When Marco drags "Product" above "Order number" and saves
  Then the agent ticket form and the web form show that order

Scenario: Reorder without dragging
  When Marco moves "Product" up with the Move up button, using a mouse or only the keyboard
  Then the result is the same as dragging (NFR A11Y-06)

Scenario: Hidden from customers
  Given "Refund issued" is not visible to end users
  When Tom opens the web form
  Then he does not see that field
```

**Out of scope:** multiple ticket forms and conditional fields (V1).

#### ADM-05 Set business hours and holidays

**As** Marco, an admin, **I want** to set our opening hours and holidays, **so that** SLA clocks, rules and chat availability match when we actually work. Phase P3 · Size M · Depends on: TEN-01

```gherkin
Scenario: Weekly schedule
  When Marco sets Monday to Friday 09:00 to 17:30 in Europe/London
  Then the schedule is saved in the workspace timezone

Scenario: Holiday
  Given 25 December is a holiday
  Then SLA business-hour clocks do not run and the chat widget shows offline mode on that day

Scenario: Daylight saving change
  Given the schedule is 09:00 to 17:30 Europe/London
  When clocks change on the last Sunday of March
  Then opening still happens at 09:00 local time

Scenario: Overlapping intervals
  When Marco enters 09:00 to 13:00 and 12:00 to 17:00 on the same day
  Then he sees "Intervals overlap" and nothing is saved
```

#### ADM-06 Clone a rule or view

**As** Marco, an admin, **I want** to clone an existing trigger, automation, macro or view, **so that** I can build a variant without starting from scratch or breaking the original. Phase P3 · Size S · Depends on: RUL-01 to RUL-04

```gherkin
Scenario: Clone is inactive
  When Marco clones the trigger "Notify group on new ticket"
  Then a copy named "Notify group on new ticket (copy)" opens inactive
  And the original is unchanged
```

### Rule engine (RUL)

The engine evaluates a shared condition language against a ticket. Conditions are an ALL list (every one true) and an ANY list (at least one true, ignored if empty).

| Condition family | Conditions (operators) |
| --- | --- |
| Ticket properties | status, priority, type (is, is not, less than, greater than for status and priority); group, assignee, requester, organisation (is, is not, includes current user's groups, is current user); channel, via (is, is not); tags (contains at least one, contains none); subject or comment text (contains words, contains string, not) |
| Custom fields | `field:<key>` (is, is not, present, not present, less than, greater than for numbers and dates) |
| Update context (triggers only) | ticket is created or updated; comment is public, private, present; current user is agent, end user, specific agent; field changed, changed to, changed from |
| People | requester language; requester is verified; organisation tier |
| Metrics | reopens, agent replies, assignee stations, group stations (comparisons) |
| Time (automations and views) | hours since created, opened, pending, on-hold, solved, assigned, updated, requester updated, assignee updated; hours until due date; hours until next SLA breach; calendar or business hours |
| SLA | SLA breached, SLA target (first reply, next reply, resolution) |
| AI suggestions | AI intent tag is, AI sentiment is (negative, neutral, positive), AI suggested priority is |

| Action | Options |
| --- | --- |
| Set status, priority, type, group, assignee | values, or (current user), (requester's org group) |
| Tags | add, remove, set (set requires a confirmation in the editor) |
| Set custom field | value or blank |
| Add CC | agent or current user |
| Notify | requester, assignee, group (default), all agents in group, specific agent with group fallback; subject and body with placeholders |
| Webhook | a configured webhook with a JSON body template |
| Slack | post to a configured channel with a message template |
| Set requester language | supported locale |
| Add internal note | text with placeholders (automations only) |

The two tables above are the catalogue every RUL story builds against. A story is done only when each condition or action it touches is covered by a test.

#### RUL-01 See my work in views

**As** Aisha, an agent, **I want** saved ticket lists such as "My open tickets" and "Unassigned in Billing", **so that** I always know what to work on next. Phase P1 (pulled forward) · Size M · Depends on: TKT-01, ADM-01, IAM-06 · NFR: PERF-07

```gherkin
Scenario: Admin creates a shared view
  When Marco creates a view with ALL conditions "status is Open" and "group is Billing", 6 columns and sort by updated
  And shares it with the Billing group
  Then Billing agents see it in their view list and other agents do not

Scenario: Agent creates a personal view
  When Aisha saves a personal view
  Then only Aisha sees it

Scenario: Slow condition warning
  When Marco adds the condition "subject contains words refund"
  Then the editor warns "This condition can make the view slow"
  And the view returns at most 10,000 tickets

Scenario: Performance
  Given a workspace with 100,000 tickets
  When Aisha opens a view
  Then the count and first page return in under 300 ms at p95

Scenario: Column limit
  When Marco adds an 11th column
  Then he sees "A view can show up to 10 columns"

Scenario: Access scope
  Given Aisha can see only tickets in her groups
  When she opens a view shared with everyone
  Then it lists only tickets she is allowed to see
```

#### RUL-02 Answer common questions with macros

**As** Aisha, an agent, **I want** one-click macros that fill a reply and set fields, **so that** I answer repeat questions quickly and consistently. Phase P1 (pulled forward) · Size M · Depends on: TKT-03, RUL-06

```gherkin
Scenario: Preview before applying
  When Aisha picks the macro "Refund approved"
  Then she sees each field change and the rendered reply before anything is saved

Scenario: Nothing saves until submit
  Given Aisha applied a macro
  When she leaves the ticket without submitting
  Then the ticket is unchanged

Scenario: Source is recorded
  When Aisha submits after applying macro 42
  Then the ticket event records source "macro:42"

Scenario Outline: Visibility
  Given a macro shared with <audience>
  Then <agent> <can> see it
  Examples:
    | audience     | agent                  | can    |
    | all agents   | any agent              | can    |
    | Billing only | an agent not in Billing | cannot |
    | personal     | another agent          | cannot |
```

#### RUL-03 Act on ticket changes with triggers

**As** Marco, an admin, **I want** triggers that run when a ticket is created or updated, **so that** routing, notifications and tagging happen without agents remembering to do them. Phase P1 (pulled forward) · Size L (split RUL-03a evaluator and ordering, RUL-03b cascade and loop protection) · Depends on: TKT-02, ADM-01

```gherkin
Scenario: Trigger fires on a match
  Given an active trigger "if created and channel is email, set group Support"
  When a ticket arrives by email
  Then the ticket's group is Support and the event source is "trigger:<id>"

Scenario: Order matters
  Given trigger A at position 1 and trigger B at position 2 both match
  When a ticket is updated
  Then A's actions apply before B's

Scenario: Restart after a change
  Given trigger A sets priority High and trigger B matches "priority is High"
  When a ticket is updated so A fires
  Then the pass restarts and B fires on the same update
  And A does not fire a second time on that update

Scenario: Cascade cap
  Given triggers that keep changing each other's conditions
  When 10 passes are reached
  Then evaluation stops, the ticket keeps its state, and Marco sees a rule error listing the trigger chain

Scenario: Reorder
  When Marco drags trigger B above trigger A, or moves it with the Move up button
  Then the stored positions change and the next update uses the new order (NFR A11Y-06)
```

**Rules:** triggers run synchronously inside the update transaction; p95 evaluation under 50 ms for 100 active triggers.

#### RUL-04 Act on time passing with automations

**As** Marco, an admin, **I want** automations such as "remind the customer after 3 days pending, close after 7", **so that** stale tickets are handled without anyone watching the clock. Phase P3 · Size L (split RUL-04a scheduler and fire-once records, RUL-04b save-time validation) · Depends on: RUL-03, ADM-05 · NFR: PERF-08, OPS-03

```gherkin
Scenario: Automation fires
  Given an automation "hours since pending greater than 72, add tag reminder_sent, notify requester"
  When the scheduler runs and a ticket has been Pending for 73 hours
  Then the reminder is sent and the tag is added

Scenario: Fires once
  Given the automation fired on a ticket
  When the scheduler runs again 5 minutes later and the ticket is unchanged
  Then it does not fire again

Scenario: Must cancel its own condition
  When Marco saves an automation whose actions do not change any condition it tests
  Then the save is refused with "This automation could fire forever"

Scenario: Must have a time condition
  When Marco saves an automation without a time condition
  Then the save is refused

Scenario: No silent caps
  Given 5,000 tickets match an automation
  When the scheduler runs
  Then all 5,000 are processed in batches, idempotently, within that 5-minute cycle

Scenario: Triggers run after
  When an automation changes a ticket
  Then triggers evaluate it with source "automation:<id>"
```

**Rules:** runs every 5 minutes; does not depend on agent logins or recent activity; fire record = automation\_id, ticket\_id, matched\_state\_hash.

#### RUL-05 Check what a rule will match before saving

**As** Marco, an admin, **I want** to see which tickets a view or automation would match while I edit it, **so that** I don't switch on a rule that hits the wrong tickets. Phase P3 · Size S · Depends on: RUL-01, RUL-04

```gherkin
Scenario: Preview
  When Marco edits the conditions of an automation
  Then he sees the matching count and the first 20 matching tickets, updated within 2 seconds

Scenario: No side effects
  When Marco previews an automation
  Then no ticket is changed and no fire record is written
```

#### RUL-06 Personalise messages with placeholders

**As** Marco, an admin, **I want** placeholders like the customer's first name and ticket link in macros and notifications, **so that** messages read as personal without manual typing. Phase P1 (pulled forward) · Size M · Depends on: TKT-01 · NFR: SEC-06

```gherkin
Scenario: Render placeholders
  Given a notification "Hi {{ticket.requester.first_name}}, re: {{ticket.title}}"
  When it is sent for Tom's ticket "Late order"
  Then the body reads "Hi Tom, re: Late order"

Scenario: Escaping
  Given a ticket title contains "<script>"
  When an HTML email renders {{ticket.title}}
  Then the value is HTML-escaped

Scenario: Unknown placeholder
  When Marco saves a macro containing {{ticket.colour}}
  Then he sees a warning and the list of valid placeholders

Scenario: Unsafe template
  Given a template with a loop over 50 iterations or rendering longer than 100 ms
  When it renders
  Then rendering stops and the rule error log records it
```

**Rules:** allowed Liquid tags are if, elsif, else, unless, case and for; placeholder list as in the catalogue.

#### RUL-07 Know who changed a rule

**As** Priya, the owner, **I want** every change to a rule recorded with before and after, **so that** when routing breaks I can see who changed what and undo it. Phase P3 · Size S · Depends on: PRV-04

```gherkin
Scenario Outline: Audited actions
  When Marco <action> a trigger
  Then an audit event stores actor, time, action and the rule's JSON before and after
  Examples:
    | action      |
    | creates     |
    | edits       |
    | reorders    |
    | deactivates |

Scenario: Agents cannot read the audit
  When Aisha opens the audit log
  Then she gets 403
```

## 10. User stories: SLAs and business hours (SLA)

Phase P3. One SLA policy per workspace with targets per priority for three metrics, measured in business hours (ADM-05) or calendar hours per target. The table defines when each clock starts, pauses and is fulfilled; every SLA story is tested against it.

| Metric | Starts | Pauses | Fulfilled by |
| --- | --- | --- | --- |
| First reply time | Ticket created by an end user | Never (business-hours clock only runs in hours) | First public agent comment |
| Next reply time | Each end-user public comment after an agent reply | Never | Next public agent comment |
| Resolution time | Ticket created | While status is Pending or On-hold | Status Solved (resumes if reopened, keeping elapsed time) |

#### SLA-01 Promise customers response times by priority

**As** Priya, the owner, **I want** reply and resolution targets per priority that run on our business hours, **so that** urgent customers are answered first and we can prove we keep our promises. Phase P3 · Size L (split SLA-01a targets and clock engine, SLA-01b warning and breach events) · Depends on: ADM-05, TKT-02, RUL-03 · Data: `ticket_sla_target`

```gherkin
Scenario Outline: Seeded targets
  Given a new workspace
  Then the SLA policy has these business-hour targets for <priority>
  Examples:
    | priority | first reply | next reply | resolution |
    | Urgent   | 1h          | 2h         | 8h         |
    | High     | 4h          | 4h         | 24h        |
    | Normal   | 8h          | 8h         | 48h        |
    | Low      | 24h         | 24h        | 120h       |

Scenario: First reply clock runs only in business hours
  Given business hours Monday to Friday 09:00 to 17:30
  And Tom creates a Normal ticket at 16:30 on Friday
  Then the first reply target is due at 16:00 on Monday

Scenario: First reply fulfilled
  When Aisha posts the first public reply
  Then the first reply target is fulfilled and a next reply target is not started until Tom replies

Scenario: Resolution clock pauses
  Given a ticket with an active resolution target
  When Aisha sets it to Pending
  Then the resolution clock pauses, and resumes when the status leaves Pending or On-hold

Scenario: Reopen keeps elapsed time
  Given a solved ticket used 10 of its 48 resolution hours
  When Tom reopens it
  Then the resolution clock resumes at 10 hours used

Scenario: Priority change
  Given a Normal ticket with an unfulfilled first reply target
  When Aisha changes priority to Urgent
  Then the target is recomputed to 1 business hour from creation and an event records the change
  And targets already fulfilled are not recomputed

Scenario: Agent-created ticket
  When Aisha creates a ticket for Tom with a public comment
  Then the first reply target is fulfilled immediately

Scenario: Warning and breach
  Given an active target
  When 75% of its time has elapsed
  Then an sla.warning event fires
  And when 100% has elapsed an sla.breached event fires
  And both are available as trigger conditions and webhook events
```

**Rules:** clock maths in the workspace timezone and DST-safe; breach evaluation runs at least every minute; each target can be set to calendar hours instead. **Out of scope:** multiple SLA policies and per-organisation policies (V1).

#### SLA-02 Audit why an SLA was met or missed

**As** Marco, an admin, **I want** to see each SLA clock's start, pauses and resumes with their causes, **so that** I can settle disputes about whether we breached. Phase P3 · Size M · Depends on: SLA-01

```gherkin
Scenario: SLA timeline
  Given a ticket whose resolution clock paused twice
  When Marco opens the ticket's SLA panel
  Then he sees start, each pause and resume with the event that caused it, the due time, fulfilment time and breach state

Scenario: Schedule change is not retroactive
  Given a target started under the old business hours
  When Marco changes business hours
  Then that target keeps its due time and only targets started afterwards use the new schedule

Scenario: Agents see but cannot edit
  When Aisha opens the SLA panel
  Then she can read the timeline and there is no way to edit it
```

#### SLA-03 Spot tickets about to breach

**As** Aisha, an agent, **I want** to see how much SLA time is left on each ticket, **so that** I work on the ones about to breach first. Phase P3 · Size S · Depends on: SLA-01, RUL-01 · NFR: A11Y-04

```gherkin
Scenario Outline: Badge state
  Given a ticket with <left> of its active target remaining
  Then the badge shows the time left and the state <state> with an icon and text, not colour alone
  Examples:
    | left     | state    |
    | 60%      | on track |
    | 20%      | at risk  |
    | none     | breached |

Scenario: SLA at risk view
  When Aisha opens the seeded view "SLA at risk"
  Then it lists tickets with a breach due within 2 business hours, soonest first
```

## 11. User stories: knowledge base (KB)

Phase P4. Cut order applies: KB-04 (languages) is cut first, then KB-03 (versioning), if the timeline slips (section 4). Editors are agents or admins with the `kb.edit` capability.

#### KB-01 Organise help content

**As** Marco, an admin, **I want** to arrange articles into categories and sections with their own visibility, **so that** customers can browse help easily and internal guides stay internal. Phase P4 · Size M · Depends on: TEN-01, IAM-05

```gherkin
Scenario: Build the structure
  When Marco creates category "Orders" with section "Returns"
  Then both get a slug and a position he can change by dragging or with Move up and Move down buttons (NFR A11Y-06)

Scenario Outline: Section visibility
  Given section "Returns" has visibility <visibility>
  When <viewer> opens it
  Then they <result>
  Examples:
    | visibility          | viewer               | result               |
    | public              | an anonymous visitor | see its articles     |
    | signed-in end users | an anonymous visitor | are asked to sign in |
    | agents only         | Tom, signed in       | get a not found page |
    | agents only         | Aisha                | see its articles     |

Scenario: Delete a non-empty section
  Given "Returns" contains articles
  When Marco deletes it
  Then he must move the articles to another section first
```

#### KB-02 Write and publish an article

**As** Aisha, an agent with kb.edit, **I want** to draft an article and publish it when ready, **so that** customers can solve common problems themselves. Phase P4 · Size M · Depends on: KB-01, TKT-04 · NFR: SEC-06

```gherkin
Scenario: Save a draft
  When Aisha writes an article in markdown and saves
  Then a draft revision is stored and the public help centre does not show it

Scenario: Publish
  When Aisha publishes the draft
  Then that revision becomes live and the article appears in its section and in search

Scenario: Images
  When Aisha uploads an image to a draft
  Then it goes through the attachment scan and is publicly served only after the article is published

Scenario: Sanitised markdown
  Given the body contains a script tag and an iframe from an unknown site
  When it renders
  Then both are removed, while a YouTube or Vimeo embed is kept

Scenario: Archive
  When Aisha archives a published article
  Then it disappears from the help centre and search and its URL returns 410

Scenario: Permission
  Given an agent without kb.edit
  When they try to save an article
  Then the API returns 403
```

#### KB-03 See and restore earlier versions

**As** Aisha, an agent with kb.edit, **I want** every save kept as a revision I can compare and restore, **so that** a bad edit never loses good content. Phase P4 · Size M · Depends on: KB-02 · Cut order: 2

```gherkin
Scenario: History
  When Aisha opens an article's History
  Then she sees every revision with author and time

Scenario: Compare
  When she selects two revisions
  Then she sees a side-by-side diff

Scenario: Restore
  When she restores revision 3 of 7
  Then revision 8 is created with revision 3's content and the history is unchanged
```

#### KB-04 Publish help in several languages

**As** Marco, an admin, **I want** human-written translations of each article per enabled language, **so that** customers outside the UK read help in their own language. Phase P4 · Size L (split KB-04a translation model and status, KB-04b locale routing and hreflang) · Depends on: KB-02, KB-06 · Cut order: 1

```gherkin
Scenario: Enable a language
  When Marco enables "fr"
  Then each article shows a French translation status of missing, draft, published or outdated

Scenario: Outdated translation
  Given the French translation is published
  When the English source is updated and published
  Then the French status becomes "outdated"

Scenario Outline: Locale choice
  Given <signal>
  When a visitor opens an article
  Then it shows in <locale>
  Examples:
    | signal                                        | locale  |
    | the URL starts with /fr/                      | French  |
    | a signed-in customer prefers German           | German  |
    | the browser sends Accept-Language es          | Spanish |
    | no signal                                     | English, the workspace default |

Scenario: Missing translation
  Given the article has no Spanish translation
  When a Spanish visitor opens it
  Then the English version shows with a notice that it is not available in Spanish

Scenario: hreflang
  When a page with published translations renders
  Then it includes hreflang alternates for each published locale
```

**Out of scope:** machine translation; translated UI strings (UI is English only, i18n-ready).

#### KB-05 Find an answer by searching

**As** Tom, a customer, **I want** to search the help centre and get relevant articles fast, **so that** I solve my problem without waiting for an agent. Phase P4 · Size M · Depends on: KB-02 · NFR: PERF-07

```gherkin
Scenario: Ranked results
  Given articles "Return an item" and "Shipping times" that mentions returns
  When Tom searches "return"
  Then "Return an item" ranks first because title matches weigh more

Scenario: Language-aware search
  When a French visitor searches "retours"
  Then French articles are searched with the French text configuration

Scenario: Speed
  Given 2,000 published articles
  Then results return in under 200 ms at p95

Scenario: Failed search recorded
  When a search returns no results
  Then the term is stored for the failed searches report

Scenario: Visibility respected
  When an anonymous visitor searches
  Then agents-only and signed-in-only articles never appear
```

#### KB-06 Browse a branded public help centre

**As** Tom, a customer, **I want** a fast help centre in the company's branding that I can also find from Google, **so that** I trust it and reach answers quickly. Phase P4 · Size M · Depends on: KB-01, KB-02 · NFR: PERF-06, A11Y-01

```gherkin
Scenario: Pages
  When Tom opens the help centre
  Then he sees home with categories, section pages, article pages and search, with the workspace logo and colour

Scenario: SEO
  When a crawler requests a published article
  Then the page has a canonical URL and meta description and is listed in /sitemap.xml

Scenario: Speed
  Then an article page reaches LCP under 1.5 seconds
```

#### KB-07 Tell us if an article helped

**As** Tom, a customer, **I want** to say whether an article helped, **so that** the team improves the articles that don't. Phase P4 · Size S · Depends on: KB-06

```gherkin
Scenario: Vote
  When Tom clicks "Yes" on "Was this helpful?"
  Then the article's helpful count goes up by one and editors see it

Scenario: Comment on No
  When Tom clicks "No"
  Then he can add an optional comment that editors see

Scenario: One vote per visitor
  When Tom votes twice on the same article in one day
  Then only his last vote counts
```

#### KB-08 Use articles while replying

**As** Aisha, an agent, **I want** to search articles from the reply box and insert a link or the text, **so that** I answer faster and point customers to self-service. Phase P4 · Size S · Depends on: KB-05, TKT-03

```gherkin
Scenario: Insert a link
  When Aisha searches "returns" in the composer and inserts the article as a link
  Then the link to the article in the requester's language is added to her reply

Scenario: Insert the body
  When she inserts the article body
  Then the body is added as editable text

Scenario: Insert is recorded
  When the reply is sent
  Then an event records which article was used, for reporting

Scenario: Agents-only article in a public reply
  When Aisha inserts a link to an agents-only article in a public reply
  Then she is warned that the customer cannot open it
```

## 12. User stories: AI assist and LLM gateway (AI)

AI in the MVP never sends anything to a customer and never changes a ticket on its own. Every output is shown to an agent, labelled as AI, and acted on by a human or by a rule an admin wrote.

Phase P5. Models: `claude-haiku-5-5` for tagging and summaries, `claude-sonnet-5-5` for drafts, a local Ollama model in development and offline demo mode. Cut order: AI sentiment and priority suggestions (part of AI-04) are cut before any other AI story.

#### AI-01 Keep AI safe, logged and within budget

**As** Priya, the owner, **I want** every AI call to go through one gateway that redacts personal data, logs usage and enforces a monthly budget, **so that** AI never leaks customer data or runs up an unexpected bill. Phase P5 · Size L (split AI-01a provider routing and logging, AI-01b redaction, AI-01c budget and kill switch) · Depends on: TEN-01 · NFR: PRIV-02, PRIV-04, OBS-01, SEC-03

```gherkin
Scenario Outline: Provider by environment
  Given the environment is <env>
  When any AI feature calls the gateway
  Then the request goes to <provider>
  Examples:
    | env                       | provider                         |
    | development               | the local Ollama model           |
    | demo with no API key      | the local Ollama model           |
    | demo with an Anthropic key | the Anthropic API, model per feature |

Scenario: Redaction
  Given a ticket containing "tom@example.com" and "07700 900123"
  When a prompt is sent to an external provider
  Then they are replaced by stable placeholders such as [EMAIL_1] and [PHONE_1]
  And the response shown to the agent has the real values restored

Scenario: Call log
  When a call completes
  Then the log records tenant, feature, model, prompt template version, input and output tokens, latency, cost estimate and the redacted prompt and response
  And the log is deleted after 30 days and on erasure of the person (PRV-02)

Scenario: Budget reached
  Given the workspace has used its 2,000,000 tokens this month
  When Aisha uses an AI feature
  Then she sees "AI limit reached for this month" and no call is made

Scenario: Switched off
  Given Priya has turned AI off for the workspace, or the global kill switch is on
  When any AI endpoint is called
  Then AI controls are hidden and the API returns 403

Scenario: Provider failure
  Given the provider errors or takes longer than 20 seconds
  Then the agent sees a retry option and the ticket is unchanged
```

**Rules:** prompt templates are versioned files in the repo; no API key ever reaches the browser; the monthly limit defaults to 2,000,000 tokens, which is also the platform cap set in configuration: admins with ai.configure can lower it but never raise it above the cap.

#### AI-02 Get a first draft of my reply

**As** Aisha, an agent, **I want** an AI draft based on the conversation and our help articles, **so that** I reply faster while staying in control of what is sent. Phase P5 · Size L (split AI-02a retrieval of articles, AI-02b streaming draft and tracking) · Depends on: AI-01, KB-05, TKT-03

```gherkin
Scenario: Draft with sources
  When Aisha clicks "Draft reply" on Tom's ticket
  Then a draft streams into the composer labelled "AI draft"
  And it lists the help articles it used as links

Scenario: Human sends
  Given a draft is in the composer
  Then nothing is sent until Aisha clicks Send
  And the sent comment records ai_assisted true and the edit distance between draft and sent text

Scenario: No relevant article
  Given no article scores above the retrieval threshold
  When Aisha requests a draft
  Then the draft says which information is missing instead of inventing a policy

Scenario: Reply language
  Given Tom's language is French
  Then the draft is written in French
```

**Rules:** input is the last 20 public messages, requester name and language, and the top 5 articles for the latest customer message; internal notes are never included.

#### AI-03 Catch up on a long ticket

**As** Aisha, an agent, **I want** a short summary of a long ticket, **so that** I can pick up a colleague's ticket without reading the whole thread. Phase P5 · Size S · Depends on: AI-01

```gherkin
Scenario: Summarise
  Given a ticket with 6 messages
  When Aisha clicks "Summarise"
  Then up to 5 bullets covering issue, what was tried, current state and next step appear in the side panel, labelled AI

Scenario: Save as note
  When Aisha clicks "Add as internal note"
  Then the summary is saved as a private note marked AI-assisted

Scenario: Too short
  Given a ticket with 3 messages
  Then the Summarise button is disabled with the hint "Needs at least 4 messages"
```

#### AI-04 Get triage suggestions on new tickets

**As** Aisha, an agent, **I want** suggested intent, sentiment and priority on new tickets, **so that** I triage faster without trusting a machine to decide for me. Phase P5 · Size M · Depends on: AI-01, RUL-03 · Cut order: sentiment and priority are cut first

```gherkin
Scenario: Suggestions appear
  When Tom creates a ticket
  Then within 10 seconds suggestion chips for intent, sentiment and priority appear on the ticket

Scenario: Accept a suggestion
  When Aisha clicks the intent chip "refund_request"
  Then the intent is applied with source "agent" and the event notes it came from an AI suggestion

Scenario: AI never applies changes
  When suggestions land
  Then no ticket field changes until a human accepts or an admin-written trigger acts

Scenario: Triggers can use suggestions
  Given Marco has a trigger "if AI sentiment is negative, add tag at_risk"
  When a negative suggestion lands
  Then triggers run with source "ai" and the tag is added by the trigger

Scenario: Intent list
  When Marco edits the intent list (seeded with 10 common intents)
  Then suggestions only use intents from that list
```

#### AI-05 Prove AI quality before release

**As** Mohsin, the product owner, **I want** an automated evaluation on a fixed set of synthetic tickets, **so that** a prompt or model change never ships if it makes answers worse. Phase P5 · Size M · Depends on: AI-01 to AI-04 · Build requirement, not a UI feature

```gherkin
Scenario: Runs on change
  When a pull request changes a prompt template or the gateway
  Then CI runs the 50 synthetic evaluation tickets against the local model

Scenario Outline: Quality bars
  Then <check> meets <target> or the check fails the build
  Examples:
    | check                                    | target             |
    | triage intent accuracy                   | at least 80%       |
    | drafts containing invented URLs or policies | zero            |
    | summaries containing all required elements | 100%              |
```

#### AI-06 Be open about where AI is used

**As** Tom, a customer, **I want** to know when AI helped write a reply and who processes my data, **so that** I can trust how my information is handled. Phase P5 · Size S · Depends on: AI-01 · NFR: PRIV-02

```gherkin
Scenario: Privacy notice
  When Tom reads the workspace privacy notice template
  Then it states which features use AI, the provider, and the provider's data-use and retention terms

Scenario: Agent labelling
  When Aisha sees any AI output
  Then it is labelled as AI-generated

Scenario: Owner control
  When Priya turns AI off in settings
  Then all AI features stop for the workspace (AI-01)
```

**Rules:** the provider's data-use and retention terms are to be confirmed against Anthropic's commercial terms at gate G4.

## 13. User stories: integrations, privacy and reporting (INT, PRV, RPT)

Epic phase P6, except INT-02 (built in P1 because email depends on it) and the PRV design work done in P0. Every PRV story gets a security review before merge (SEC-01).

### Integrations (INT)

#### INT-01 Send ticket events to our other systems

**As** a tenant developer, **I want** signed webhooks for ticket, chat and user events, **so that** I can connect our CRM or order system without polling. Phase P6 · Size L (split INT-01a config and signing, INT-01b delivery, retries and log) · Depends on: RUL-03, TKT-02 · NFR: SEC-03, SEC-07, OPS-03

```gherkin
Scenario: Create a webhook
  When Marco adds a webhook with an HTTPS URL, event types and optional headers
  Then a signing secret is generated and shown once only

Scenario: Signed delivery
  When a subscribed event occurs
  Then a JSON POST with id, type, created_at, tenant_id and data is sent
  And it carries X-Helpdesk-Event-Id and X-Helpdesk-Signature "t=<unix>,v1=<hex HMAC-SHA256 of t.body>"

Scenario: Receiver verifies
  Given the receiver recomputes the HMAC with the secret
  Then the signature matches, and a timestamp older than 5 minutes should be rejected as a replay (documented)

Scenario: Retries
  Given the endpoint returns 500 or takes over 10 seconds
  Then delivery is retried after 1 min, 5 min, 30 min, 2 h, 6 h and 24 h, then marked failed

Scenario: Auto-disable
  Given 50 consecutive deliveries have failed
  Then the webhook is disabled and admins are emailed

Scenario: Delivery log
  When Marco opens the delivery log
  Then he sees each attempt from the last 14 days with status, latency and the first 2 KB of the response, and can redeliver

Scenario Outline: SSRF protection
  When Marco saves a webhook to <url>
  Then it is rejected with "This address isn't allowed"
  Examples:
    | url                         |
    | http://example.com/hook     |
    | https://127.0.0.1/hook      |
    | https://10.0.0.5/hook       |
    | https://169.254.169.254/x   |
    | a hostname resolving to 192.168.1.10 |
```

**Rules:** the address check runs on save and again at delivery time (DNS rebinding); chat.message events are not sent by webhook in MVP.

#### INT-02 Swap email providers without rewriting the app

**As** Mohsin, the product owner, **I want** email sending and receiving behind one adapter, **so that** changing provider later means writing one adapter, not touching ticket code. Phase P1 (pulled forward) · Size M · Depends on: TEN-01 · NFR: SEC-03

```gherkin
Scenario: Contract tests
  Given the adapter interface sendEmail, parseInbound and verifyWebhook
  When the contract test suite runs against the chosen provider adapter and a fake adapter
  Then both pass the same tests

Scenario: Unsigned inbound webhook
  When an inbound email webhook arrives with an invalid signature
  Then it is rejected with 401 and no ticket is created

Scenario: Provider outage
  Given the provider returns errors
  When an agent reply is sent
  Then the send job retries with backoff and the comment shows "Delivery delayed" until it succeeds
```

#### INT-03 Get Slack alerts for important tickets

**As** Priya, the owner, **I want** urgent or breached tickets posted to a Slack channel, **so that** the team reacts even when nobody is watching the helpdesk. Phase P6 · Size M · Depends on: RUL-03, RUL-06 · Cut order: 3

```gherkin
Scenario: Connect Slack
  When Marco connects Slack with OAuth
  Then only the chat:write scope is requested and he can pick channels in Notify and Slack rule actions

Scenario: Message content
  When a rule posts a ticket to Slack
  Then the message has ticket number, subject, priority and link, and no message body unless the template adds it

Scenario: Personal data warning
  When Marco adds {{ticket.latest_public_comment}} to a Slack template
  Then he sees a warning that bodies may contain personal data

Scenario: Slack is disconnected
  Given the Slack token was revoked
  When a rule tries to post
  Then a rule error is logged for admins and the ticket update still succeeds
```

**Out of scope:** replying from Slack, two-way sync (V1).

### Privacy and compliance (PRV)

#### PRV-01 Give a customer a copy of their data

**As** Marco, an admin (all admins hold privacy.manage in the MVP), **I want** to export everything we hold about a person, **so that** we answer access requests under UK GDPR, EU GDPR and CCPA on time. Phase P6 · Size M · Depends on: TKT-01, CHT-05, AI-01, PRV-04

```gherkin
Scenario: Export
  When Marco exports Tom's data
  Then within 5 minutes a JSON file is ready containing Tom's profile, linked identities, organisations, tickets he requested or was copied on with public comments, chat messages, attachment list with links valid 24 hours, KB feedback, AI logs about his tickets and audit events about him

Scenario: Internal notes are excluded
  Then agents' internal notes are not in the export

Scenario: Permission
  When an agent tries to export
  Then the API returns 403

Scenario: Recorded
  Then the export is written to the audit log
```

#### PRV-02 Erase a customer on request

**As** Marco, an admin, **I want** to erase a person's personal data while keeping our ticket statistics, **so that** we honour deletion requests without breaking reports. Phase P6 · Size L (split PRV-02a erasure job, PRV-02b search and AI log cleanup) · Depends on: PRV-01

```gherkin
Scenario: Confirm erasure
  When Marco types Tom's email to confirm erasure
  Then within 15 minutes Tom's name, email, phone and linked identities are deleted
  And his comment bodies become "[erased]", his uploads, raw inbound emails and AI logs about his tickets are deleted
  And search indexes are rebuilt for affected tickets and a user.erased webhook is sent

Scenario: Tickets keep their statistics
  When an agent opens one of Tom's old tickets
  Then status, timestamps and metrics remain and the requester shows "Erased user"

Scenario: Internal notes need review
  Given an internal note mentions Tom by name
  Then it is flagged for manual review

Scenario: Review flagged notes
  Given 3 internal notes were flagged after an erasure
  When Marco opens Privacy > Needs review
  Then he sees each note with its ticket and can edit the note or mark it reviewed
  And each action is written to the audit log
  And the list is empty once every note is reviewed

Scenario: Audit without personal data
  Then the audit log records who erased, when, and counts of records affected, with no erased data

Scenario: Wrong confirmation
  When Marco types a different email
  Then nothing is erased
```

#### PRV-03 Delete old tickets automatically

**As** Priya, the owner, **I want** closed tickets deleted after a period I choose, **so that** we don't keep personal data longer than we need. Phase P6 · Size M · Depends on: PRV-02

```gherkin
Scenario: Retention runs
  Given retention is set to 24 months
  When the nightly job runs
  Then tickets closed more than 24 months ago are hard-deleted with comments, attachments and AI logs
  And the count is written to the audit log

Scenario Outline: Allowed values
  When Priya sets retention to <months>
  Then the setting is <result>
  Examples:
    | months | result   |
    | off    | saved    |
    | 6      | saved    |
    | 120    | saved    |
    | 3      | refused  |

Scenario: Owner only
  When Marco, an admin, tries to change retention
  Then he gets 403
```

#### PRV-04 Keep a tamper-proof audit log

**As** Priya, the owner, **I want** every sensitive action recorded and kept for 400 days, **so that** we can investigate incidents and show regulators what happened. Phase P0 design, P6 build · Size M · Depends on: TEN-02 · NFR: OBS-04

```gherkin
Scenario Outline: Audited events
  When <event> happens
  Then an append-only audit event stores actor, IP, user agent, action, target and before and after where relevant
  Examples:
    | event                         |
    | a login or failed login       |
    | a 2FA change                  |
    | an identity link or unlink    |
    | a session revoke              |
    | a role change                 |
    | a rule change                 |
    | a data export or erasure      |

Scenario: Append only
  When any database role tries to update or delete an audit row
  Then the database refuses

Scenario: Filter and export
  When Priya filters the audit log by actor and date and exports
  Then she gets a CSV of the matching events

Scenario: Retention
  Then audit events older than 400 days are removed by the nightly job
```

#### PRV-05 Offer chat without a cookie banner

**As** Priya, the owner, **I want** the chat widget to need no consent banner, **so that** adding chat doesn't hurt our website's conversion or compliance. Phase P2 (with CHT-01) · Size S · Depends on: CHT-01

```gherkin
Scenario: No cookies and no third parties
  When a visitor loads a page with the widget
  Then the widget sets no cookies, loads no third-party scripts, and stores only the visitor token in localStorage

Scenario: Documented
  Then the tenant setup guide explains why the widget needs no consent banner
```

### Reporting (RPT)

#### RPT-01 See how support is performing

**As** Priya, the owner, **I want** a dashboard of volumes, response times and SLA results, **so that** I can see whether we're keeping up and where to act. Phase P6 · Size L (split RPT-01a daily aggregates, RPT-01b dashboard UI) · Depends on: TKT-02, SLA-01, CHT-05, KB-05 · Definitions: section 19

```gherkin
Scenario: Dashboard content
  When Priya opens the dashboard for the last 30 days
  Then she sees tickets created, tickets solved (solved by automation shown separately), backlog by status and group, median and p90 first reply and full resolution time, SLA attainment per metric, chats started, median chat wait, KB views, deflections and failed searches

Scenario: Filters
  When she filters by group Billing and channel email
  Then every figure reflects only those tickets

Scenario: Timezone
  Then days are counted in the workspace timezone

Scenario: Speed
  Given 100,000 tickets
  Then the dashboard loads in under 2 seconds from daily tables refreshed every 5 minutes

Scenario: Agents
  When Aisha opens reporting
  Then she sees her own figures and the figures of the groups she belongs to, as the permissions matrix says
  And she cannot see another agent's individual row
```

#### RPT-02 Export tickets to a spreadsheet

**As** Marco, an admin, **I want** to export the tickets in a view or search as CSV, **so that** I can analyse them in a spreadsheet. Phase P6 · Size S · Depends on: RUL-01, TKT-08, INT-02

```gherkin
Scenario: Export
  When Marco exports the view "Open in Billing"
  Then a CSV with all system and custom fields, without comment bodies, is generated in the background
  And Marco is emailed a link that expires after 24 hours

Scenario: CSV injection
  Given a subject starts with "="
  Then the cell is escaped so spreadsheets do not run it as a formula

Scenario: Permission
  When Aisha tries to export
  Then she gets 403
```

## 14. Data model

Postgres 17 is the single source of truth. The model mirrors Zendesk's API objects (tickets, audits, comments, users, organisations, groups, ticket fields, views, macros, triggers, automations, SLA policies, Help Center articles and translations, webhooks) so a V1 Zendesk importer maps one to one.

&#91;embedded content: Entity groups and how they relate · 5 areas\]

Rules read and change tickets; every change is a `ticket_event`; events go to the outbox, which feeds webhooks, Slack, notifications and the audit trail.

### Conventions

- Primary keys are UUIDv7 (time-ordered). Tickets also have `number`, sequential per tenant, used in the UI and email subjects.
- Every tenant-owned table has `tenant_id uuid not null`, an index leading with `tenant_id`, and an RLS policy `tenant_id = current_setting('app.tenant_id')::uuid`. Agent scope (IAM-06) is a second policy on `ticket` and its children.
- Timestamps are `timestamptz` in UTC; display converts to tenant or user timezone.
- Soft delete only where stated (`archived_at`); erasure and retention hard-delete or redact.
- Transactional outbox: domain events are inserted into `outbox_event` in the same transaction as the change; a worker publishes them.

### Entity reference

| Table | Key columns | Relationships and rules |
| --- | --- | --- |
| tenant | id, subdomain, name, timezone, default\_locale, locales\[\], access\_mode, region, ai\_enabled, ai\_token\_budget, retention\_months, widget\_secret\_hash | Root of everything. `region` fixed to `eu` in MVP. |
| user | id, tenant\_id, role (end\_user, agent, admin, owner), email (citext), name, locale, timezone, password\_hash (argon2id), totp\_secret\_enc, ticket\_scope, chat\_capacity, presence, organization\_id, tags\[\], is\_verified, erased\_at | Unique (tenant\_id, email). Agent fields null for end users. |
| identity\_link | id, tenant\_id, user\_id, provider (google, apple), provider\_subject, provider\_email, linked\_at | Unique (tenant\_id, provider, provider\_subject). |
| session | id, user\_id, created\_at, last\_seen\_at, ip\_hash, user\_agent, revoked\_at | Session token stored hashed. |
| group / group\_membership | id, tenant\_id, name / group\_id, user\_id | Agent in at least one group. |
| organization / organization\_domain | id, tenant\_id, name, tier, tags\[\], notes / organization\_id, domain | Domain unique per tenant. |
| ticket | id, tenant\_id, number, subject, status, status\_category, priority, type, due\_at, requester\_id, submitter\_id, assignee\_id, group\_id, organization\_id, channel, via, tags\[\], locale, created\_at, updated\_at, solved\_at, closed\_at, follow\_up\_of\_id, is\_demo | Indexes on (tenant\_id, status, group\_id), (tenant\_id, assignee\_id, status), GIN on tags. |
| ticket\_event | id, tenant\_id, ticket\_id, actor\_id, source, changes jsonb (field, from, to), comment\_id, created\_at | Append-only: no UPDATE or DELETE grants except the erasure role. |
| comment | id, tenant\_id, ticket\_id, author\_id, public, body\_md, body\_html, channel, ai\_assisted, chat\_seq, client\_msg\_id, created\_at | Chat messages are comments with `chat_seq`; unique (ticket\_id, client\_msg\_id). |
| attachment | id, tenant\_id, comment\_id or article\_id, filename, content\_type, size, storage\_key, scan\_status (pending, clean, infected) | Downloadable only when clean. |
| ticket\_field / ticket\_field\_value | id, tenant\_id, key, type, title, options jsonb, flags, position, archived\_at / ticket\_id, field\_id, value\_text, value\_num, value\_date, value\_bool, value\_options\[\] | One typed column used per field type. |
| ticket\_cc | ticket\_id, user\_id |  |
| ticket\_metrics | ticket\_id, reopens, agent\_replies, assignee\_stations, group\_stations, first\_reply\_at, first\_resolved\_at, full\_resolution\_minutes | Maintained in the event transaction. |
| ticket\_sla\_timer | id, ticket\_id, metric, target\_minutes, business\_hours, started\_at, paused\_intervals jsonb, due\_at, fulfilled\_at, breached\_at | One row per metric instance. |
| chat\_session | id, tenant\_id, ticket\_id, visitor\_token\_hash, state (queued, active, ended, visitor\_left), queued\_at, assigned\_at, ended\_at, last\_seq | 1:1 with a chat ticket. |
| view / macro / trigger / automation | id, tenant\_id, title, active, position, visibility (all, groups\[\], user\_id), conditions jsonb, actions jsonb (+ columns, sort for views) | Condition and action JSON validated by shared Zod schemas. |
| automation\_fire | automation\_id, ticket\_id, matched\_state\_hash, fired\_at | Primary key (automation\_id, ticket\_id, matched\_state\_hash). |
| sla\_policy / schedule / holiday | id, tenant\_id, targets jsonb / weekly\_intervals jsonb, timezone / schedule\_id, date, name | One active policy and schedule in MVP. |
| kb\_category / kb\_section / kb\_article | id, tenant\_id, slug, position, visibility; article: section\_id, author\_id, status, tags\[\], source\_locale |  |
| kb\_translation / kb\_revision | article\_id, locale, title, body\_md, status, published\_revision\_id, search\_vector / id, article\_id, locale, title, body\_md, author\_id, created\_at | Unique (article\_id, locale). Revisions never edited. |
| kb\_feedback | article\_id, locale, helpful, comment, user\_id or visitor hash |  |
| outbox\_event | id, tenant\_id, type, payload jsonb, created\_at, published\_at | Drained by a worker. |
| webhook / webhook\_delivery | id, tenant\_id, url, events\[\], secret\_enc, active, failure\_count / id, webhook\_id, event\_id, attempt, status\_code, latency\_ms, response\_snippet, next\_attempt\_at |  |
| audit\_event | id, tenant\_id, actor\_id, ip\_hash, action, target\_type, target\_id, before jsonb, after jsonb, created\_at | Append-only, 400-day retention. |
| ai\_call\_log | id, tenant\_id, ticket\_id, feature, model, template\_version, tokens\_in, tokens\_out, latency\_ms, prompt\_redacted, output\_redacted | 30-day retention. |
| suspended\_email | id, tenant\_id, from, subject, reason, raw\_storage\_key, created\_at | 14-day retention. |
| slack\_connection, email\_domain, allow\_block\_rule, intent | supporting configuration tables |  |

## 15. API design

One REST API serves the agent app, portal, widget and (from V1) public API keys. It is specified OpenAPI-first in `packages/api-spec/openapi.yaml`; server validation and the TypeScript client are generated from it. Resource names follow Zendesk's API so the importer and anyone who knows Zendesk can map them.

### Conventions

- Base path `https://<subdomain>.<domain>/api/v1`. Tenant is resolved from the host; a token for another tenant gets 404.
- Auth: session cookie for first-party apps (with CSRF double-submit token on unsafe methods); widget uses a short-lived visitor JWT (15 minutes, refreshed with the visitor token); V1 adds API keys and OAuth.
- JSON only, `snake_case` fields, ISO 8601 UTC timestamps, UUID ids plus `number` on tickets.
- Cursor pagination: `?page[size]=50&page[after]=<cursor>`; responses include `meta.has_more` and `links.next`. Max page size 100. No offset pagination.
- Side-loading: `?include=users,groups,organizations` returns referenced records once in top-level arrays.
- Filtering on list endpoints via the search operator syntax (`?query=status:open group:Support`).
- Idempotency: unsafe requests accept `Idempotency-Key` (stored 24 h); chat messages require a `client_msg_id`.
- Optimistic concurrency on tickets: `If-Match: <updated_at etag>`; stale writes get 412 with the current ticket.
- Errors: RFC 9457 problem JSON `{ type, title, status, detail, errors: [{ field, code, message }] }`.
- Rate limits per tenant and per user: 700 requests/minute per tenant, 200 per user; headers `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`; 429 with `Retry-After`.
- Versioning: breaking changes only in `/v2`; additive changes anytime; deprecations announced with a `Deprecation` header 90 days ahead.

### Resources (MVP)

| Resource | Endpoints | Notes |
| --- | --- | --- |
| Tickets | `GET/POST /tickets`, `GET/PATCH /tickets/{id}`, `POST /tickets/bulk_update`, `POST /tickets/{id}/duplicate_of` | PATCH accepts a `comment` object; applies triggers before responding. |
| Ticket events | `GET /tickets/{id}/events` | Read-only audit trail. |
| Comments | `GET /tickets/{id}/comments`, `POST /tickets/{id}/comments` | `public` flag; end users forced public. |
| Attachments | `POST /uploads` (returns token), `GET /attachments/{id}/download` | Upload then reference token in comment. |
| Search | `GET /search?query=` | Mixed results with `result_type`. |
| Users | `GET/POST /users`, `GET/PATCH/DELETE /users/{id}`, `GET /users/me`, `POST /users/{id}/export`, `POST /users/{id}/erase` | DELETE deactivates; erase is PRV-02. |
| Identities | `GET /users/me/identities`, `POST /users/me/identities/{provider}/link`, `DELETE /users/me/identities/{id}` | IAM-03. |
| Sessions | `GET /users/me/sessions`, `DELETE /users/me/sessions/{id}` |  |
| Organisations | `GET/POST /organizations`, `GET/PATCH/DELETE /organizations/{id}` |  |
| Groups | `GET/POST /groups`, `GET/PATCH/DELETE /groups/{id}`, `/group_memberships` |  |
| Ticket fields | `GET/POST /ticket_fields`, `PATCH/DELETE /ticket_fields/{id}`, `POST /ticket_fields/{id}/restore` | DELETE archives. |
| Views | `GET/POST /views`, `GET/PATCH/DELETE /views/{id}`, `GET /views/{id}/tickets`, `GET /views/{id}/count`, `POST /views/preview` |  |
| Macros | `GET/POST /macros`, `PATCH/DELETE /macros/{id}`, `GET /tickets/{id}/macros/{macro_id}/apply` | Apply returns the preview, never saves. |
| Triggers, automations | `GET/POST /triggers`, `PATCH/DELETE /triggers/{id}`, `PUT /triggers/reorder`; same for `/automations`, plus `POST /automations/preview` |  |
| SLA policy, schedule | `GET/PUT /sla_policy`, `GET/PUT /schedule`, `GET /tickets/{id}/sla` |  |
| Chat | `POST /chat/sessions` (widget), `GET /chat/sessions/{id}/messages?after_seq=`, `POST /chat/sessions/{id}/messages`, `POST /chat/sessions/{id}/transfer`, `POST /chat/sessions/{id}/end`, `PUT /agents/me/presence` | Realtime via Socket.IO (section 16); REST is the fallback and the source of truth. |
| Help centre | `/help_center/categories`, `/sections`, `/articles`, `/articles/{id}/translations/{locale}`, `/articles/{id}/revisions`, `POST /articles/{id}/revisions/{rev}/restore`, `GET /help_center/search?query=&locale=`, `POST /articles/{id}/feedback` | Public GETs need no auth for public sections. |
| AI | `POST /tickets/{id}/ai/draft` (SSE stream), `POST /tickets/{id}/ai/summary`, `GET /tickets/{id}/ai/suggestions` |  |
| Webhooks | `GET/POST /webhooks`, `PATCH/DELETE /webhooks/{id}`, `GET /webhooks/{id}/deliveries`, `POST /webhooks/{id}/deliveries/{d}/redeliver`, `POST /webhooks/{id}/test` |  |
| Admin | `/suspended_emails`, `/audit_events`, `/allow_block_rules`, `/tenant` (settings), `/exports` |  |
| Inbound | `POST /inbound/email/{provider}` | Provider-signed; not tenant-host based. |

### Events

Published to the outbox, delivered to webhooks, Slack, notifications and the realtime layer. Names are `resource.action`.

`ticket.created`, `ticket.updated` (with `changes`), `ticket.comment_added` (public flag), `ticket.status_changed`, `ticket.assigned`, `ticket.solved`, `ticket.reopened`, `sla.warning`, `sla.breached`, `chat.started`, `chat.agent_joined`, `chat.message_created`, `chat.ended`, `user.created`, `user.updated`, `user.erased`, `organization.created`, `organization.updated`, `kb.article_published`, `webhook.disabled`.

Webhooks receive all except `chat.message_created` (too chatty; V1 option).

## 16. Real-time chat architecture

Socket.IO runs inside the Fastify API process, with the Redis adapter so more than one API instance can run later. Postgres is the source of truth: a message is acknowledged only after it is committed, and every client can rebuild its state from REST.

&#91;embedded content: Runtime components · MVP on one machine, horizontally scalable\]

Clients hold one socket each; the API commits to Postgres, then fans out through Redis; workers handle everything slow or scheduled.

### Rooms and authorisation

- `tenant:<id>:agents` (presence, queue counts), `agent:<id>` (personal notifications), `ticket:<id>` (viewers, typing, collision), `chat:<id>` (both sides of one chat), `view:<id>` (list invalidations).
- On connect, the server authenticates the session cookie (agents) or visitor JWT (widget) and joins only rooms the user may see; joining `ticket:<id>` re-checks IAM-06 scope. Clients cannot name rooms themselves.

### Message flow (CHT-05)

1. Client sends `chat:send { chat_id, client_msg_id, body, attachment_tokens }`.
2. Server validates, then in one transaction: locks `chat_session` row, increments `last_seq`, inserts the `comment` with `chat_seq` and `client_msg_id` (unique, so a retry returns the existing row), writes `ticket_event` and `outbox_event`.
3. After commit, server acks the sender `{ client_msg_id, seq, created_at }` and emits `chat:message` to room `chat:<id>` via Redis.
4. Receivers render by `seq`; on a gap (received seq greater than last seen + 1) they call `GET /chat/sessions/{id}/messages?after_seq=` before rendering.
5. Receivers emit `chat:seen { seq }`; the server stores the highest seen seq per side and relays it.
6. Triggers run on the update after commit (asynchronously for chat messages so they never delay delivery).

### Routing (CHT-04)

- A routing worker consumes `chat.started` and agent capacity changes. Per tenant and group, a Redis sorted set holds queued chats by `queued_at`; agent load is a Redis hash refreshed from Postgres every minute to correct drift.
- Assignment uses a Redis Lua script so two workers cannot assign the same chat or exceed an agent's capacity.

### Presence

- Agent presence is set explicitly and kept alive by socket heartbeats (every 25 s); a socket gone for 60 s marks the agent Away for routing, and Offline after 10 minutes.

### Delivery guarantees

- At-least-once delivery to clients, exactly-once storage via `client_msg_id`, ordering by `seq`.
- If Redis is unavailable, messages are still stored and acked; clients poll REST every 5 s until the socket recovers.

### Scale targets for the MVP host

- 500 concurrent sockets and 50 messages per second on the Mac mini M4 with p95 under 500 ms (NFR-PERF-03), verified by a k6 load test in week 12.

## 17. Permissions matrix

Roles are bundles of the capabilities below (IAM-05). "Scoped" means limited by the agent's ticket-access scope (IAM-06). "Own" means only records the user created or is the requester or CC on. Every "Yes" for a capability that touches personal data is logged in the audit log when used on another person's record.

| Capability | End user | Agent | Admin | Owner |
| --- | --- | --- | --- | --- |
| `ticket.create` | Own (portal, email, chat) | Yes | Yes | Yes |
| `ticket.read` | Own | Scoped | All | All |
| `ticket.update` (status, priority, assignee, fields) | No | Scoped | All | All |
| `ticket.comment.public` | Own | Scoped | All | All |
| `ticket.comment.internal` / read internal notes | No | Scoped | All | All |
| `ticket.bulk_update` | No | Scoped | All | All |
| `ticket.export_csv` | No | No | Yes | Yes |
| `email.suspended.manage` (view, recover, delete suspended email) | No | No | Yes | Yes |
| `user.reset_2fa` | No | No | Agents only | Yes |
| `chat.accept` / `chat.transfer` | No | Yes | Yes | Yes |
| `user.read` (end users) | Self | Yes | Yes | Yes |
| `user.create_end_user` / edit end user | Self (profile only) | Yes | Yes | Yes |
| `user.manage_agents` (invite, role, groups, scope, deactivate) | No | No | Yes, except owner | Yes |
| `org.manage` | No | Read; edit notes | Yes | Yes |
| `identity.link` (Google, Apple) | Self | No (V1 SSO) | No | No |
| `session.revoke` | Self | Self | Self and any agent | Self and anyone |
| `macro.use` | No | Shared and own | Yes | Yes |
| `macro.manage_personal` / `view.manage_personal` | No | Yes | Yes | Yes |
| `macro.manage_shared` / `view.manage_shared` | No | No | Yes | Yes |
| `rules.manage` (triggers, automations, SLA, schedule, fields) | No | No | Yes | Yes |
| `kb.read` | Public and signed-in sections | All | All | All |
| `kb.edit` / `kb.publish` | No | Yes (seeded); admin can revoke per agent | Yes | Yes |
| `kb.manage_structure` (categories, sections, locales) | No | No | Yes | Yes |
| `ai.use` (draft, summary, suggestions) | No | Yes | Yes | Yes |
| `ai.configure` (toggle, budget, intents) | No | No | Yes | Yes |
| `integrations.manage` (webhooks, Slack, email domain, widget) | No | No | Yes | Yes |
| `reports.view` | No | Own and group stats | Yes | Yes |
| `audit.view` | No | No | Yes | Yes |
| `privacy.manage` (export, erase) | Request only (by contacting support) | No | Yes | Yes |
| `tenant.settings` (access mode, retention, locales, demo data) | No | No | Yes, except retention | Yes |
| `tenant.transfer_ownership` / delete tenant | No | No | No | Yes |

**Security Lead note:** admins can erase data but not change retention or delete the tenant; those stay with the owner so one compromised admin account cannot destroy everything. Product would like admins to have retention; Security wins for MVP.

## 18. Non-functional requirements

Targets assume the Mac mini M4 host with a seeded tenant of 100k tickets, 1M comments and 25 agents, unless stated.

### Performance (NFR-PERF)

| ID | Requirement | Target |
| --- | --- | --- |
| PERF-01 | API read endpoints | p95 under 200 ms, p99 under 500 ms |
| PERF-02 | API write endpoints including triggers | p95 under 400 ms |
| PERF-03 | Chat message end to end, agent to visitor | p95 under 500 ms at 50 messages/s |
| PERF-04 | Agent app first load (cold, broadband) | LCP under 2.5 s; JS under 300 KB gzipped for the ticket route |
| PERF-05 | Widget | Under 60 KB gzipped initial; no layout shift on the host page |
| PERF-06 | Help centre article page | Server-rendered, LCP under 1.5 s, cached at the edge |
| PERF-07 | Search and views | Under 500 ms and 300 ms (TKT-08, RUL-01) |
| PERF-08 | Automation cycle | Whole tenant evaluated in under 60 s every 5 minutes |

### Security (NFR-SEC)

- SEC-01 OWASP ASVS 4 Level 2 as the checklist; every PR touching auth, sessions, RLS, uploads, webhooks or personal data gets a security review (agent plus human at gate G2).
- SEC-02 TLS everywhere (Cloudflare Tunnel terminates public TLS; internal Docker network only). HSTS, strict CSP on first-party apps (no inline script), `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'` except the widget iframe.
- SEC-03 Passwords argon2id; TOTP secrets and webhook and Slack secrets encrypted with AES-256-GCM using a key from the environment (KMS at G4); session and visitor tokens stored hashed.
- SEC-04 Secrets never in the repo: `.env` files git-ignored, secret scanning (gitleaks) in CI and pre-commit.
- SEC-05 Dependency scanning (npm audit plus OSV) in CI; high and critical block merges; container images scanned (Trivy).
- SEC-06 Input validation at the edge with generated schemas; output encoding in templates; markdown sanitised with an allowlist.
- SEC-07 SSRF protection on webhooks and any URL fetch; upload type checks by magic bytes, not extension.
- SEC-08 Rate limits per IP, user and tenant on auth, signup, widget, form and API (section 15).
- SEC-09 Backups: nightly `pg_dump` encrypted with age to a second disk and a weekly off-site copy (demo data only); restore drill once before G3.

### Privacy (NFR-PRIV)

- PRIV-01 Data minimisation: IP addresses stored as salted hashes except in security logs (30 days).
- PRIV-02 Records of processing, sub-processor list (hosting, email provider, Anthropic, Slack, Cloudflare) and DPA template drafted before G4.
- PRIV-03 No production personal data on the Mac mini; demo tenants are flagged and the signup page shows "Demo environment, do not enter real customer data" until G4.
- PRIV-04 Data stays in the EU region after G4; any non-EU sub-processor (for example the LLM API) is covered by an adequacy decision or SCCs/IDTA, documented at G4.

### Accessibility (NFR-A11Y)

- A11Y-01 WCAG 2.2 AA for agent app, portal, help centre and widget.
- A11Y-02 Full keyboard operation, visible focus, skip links; the chat widget traps focus only while open and returns it on close.
- A11Y-03 New chat messages announced via an ARIA live region (polite); typing indicators not announced.
- A11Y-04 Colour contrast 4.5:1 for text; status and SLA badges never rely on colour alone (icon plus text).
- A11Y-05 axe-core checks in Playwright for every page in CI; zero serious or critical violations to merge.
- A11Y-06 Every drag-and-drop interaction (form layout, rule order, knowledge base structure) also works with Move up and Move down buttons that a single pointer or the keyboard can use (WCAG 2.2 SC 2.5.7).

### Audit and observability (NFR-OBS)

- OBS-01 Structured JSON logs with request ID, tenant ID and user ID; no message bodies or personal data in logs.
- OBS-02 OpenTelemetry traces across API, Socket.IO and workers; metrics in Prometheus with a Grafana dashboard (local containers).
- OBS-03 Health endpoints `/healthz` (liveness) and `/readyz` (Postgres, Redis, storage reachable).
- OBS-04 Audit log per PRV-04; rule errors (cascade limits, webhook failures) visible to tenant admins.

### Reliability and operations (NFR-OPS)

- OPS-01 Everything runs with `docker compose up` on macOS (Apple Silicon) and Linux amd64; images are multi-arch.
- OPS-02 Zero-downtime migrations: expand and contract only; every migration reversible or explicitly marked.
- OPS-03 Workers are idempotent; jobs retry with backoff; dead-letter queue visible in an admin page.
- OPS-04 Target availability on the Mac mini is best effort; the cloud target after G4 is 99.9% monthly.
- OPS-05 Browser support: last 2 versions of Chrome, Edge, Firefox, Safari; widget also on iOS Safari 16+ and Android Chrome.

### Quality (NFR-QA)

- QA-01 Unit and integration tests with Vitest; Postgres integration tests use Testcontainers; coverage 80% lines on `packages/domain`.
- QA-02 Every acceptance criterion in sections 5 to 13 has an automated test tagged with its requirement ID, or a manual test signed at a gate.
- QA-03 Playwright end-to-end tests for journeys J1 to J5 run on every merge to main.
- QA-04 k6 load test for PERF-01 to PERF-03 before G3.

## 19. Analytics and reporting: metric definitions

Every metric is computed from `ticket_event`, `ticket_metrics` and `ticket_sla_timer`, in the tenant timezone, and documented in the UI tooltip with the definition below.

| Metric | Definition | Business or calendar hours |
| --- | --- | --- |
| Tickets created | Tickets with `created_at` in range, excluding suspended and demo-flagged in live tenants | n/a |
| Tickets solved | Tickets whose first transition to Solved is in range, by an agent or API; shown separately: solved by automation (`source` starts with `automation:`) | n/a |
| Backlog | Tickets currently New, Open, Pending or On-hold, by status and group | n/a |
| First reply time | `first_reply_at - created_at` for tickets created by end users with at least one public agent reply; median and p90 | Both shown; business is default |
| Full resolution time | Time from creation to the last Solved transition, for tickets solved in range; median and p90 | Both |
| Requester wait time | Resolution time minus time in Pending | Business |
| SLA attainment | Achieved targets / (achieved + breached) per metric, for targets that ended in range | As configured |
| One-touch resolution | Solved tickets with exactly one public agent reply / all solved | n/a |
| Reopen rate | Solved tickets with `reopens` above zero / all solved | n/a |
| Chats started, chat wait time | Chats created; median of `assigned_at - queued_at` for chats that were assigned | Calendar |
| Missed chats | Chats that converted to offline or ended before assignment / chats started | n/a |
| KB article views, helpful rate | Unique sessions per article per day; Yes / (Yes + No) | n/a |
| Deflections | Web form sessions where a suggested article was opened and no ticket was submitted within 30 minutes | n/a |
| Failed searches | Help centre searches with zero results, top 20 terms | n/a |
| AI draft acceptance | Sent comments with `ai_assisted` / drafts generated; and median edit distance | n/a |
| Agent activity | Public replies, solved tickets and median first reply per agent (visible to admins; agents see their own row and their groups' totals) | Business |

Product analytics for the team itself (feature usage, funnel from signup to first ticket) is collected first-party in Postgres only, with no third-party trackers, and is anonymised per tenant.

## 20. Risks and open questions

### Risks

| Risk | Likelihood | Impact | Mitigation | Owner role |
| --- | --- | --- | --- | --- |
| MVP scope (84 features) overruns 12 weeks | High | High | Cut order in section 4; weekly burn-down against requirement IDs; the orchestrator flags at week 6 and week 10 | Product |
| Cross-tenant data leak | Low | Critical | RLS on every table, generated leak tests, security review gate G2 | Security |
| Rule engine edge cases (loops, ordering, time) | Medium | High | Cascade cap, fire-once records, property-based tests on the evaluator, preview match | Architect, QA |
| Chat message loss or reordering under reconnects | Medium | High | Sequence numbers, idempotent sends, chaos test that kills sockets mid-conversation | Realtime, QA |
| Inbound email edge cases (encodings, threading, loops) | High | Medium | Corpus of 200 real-world sample emails (synthetic, anonymised) in tests; suspended queue | Backend |
| Residential hosting: power cuts, ISP changes, home IP exposure | Medium | Medium | Cloudflare Tunnel (no open ports), demo data only, nightly backups, G4 move before any customer | DevOps |
| AI drafts state wrong policy | Medium | Medium | Human-in-the-loop only, grounding in KB, eval harness, hallucination checks | AI, QA |
| Apple Sign in setup (paid developer account, domain verification, private relay) | Medium | Low | Treated as its own ticket with a checklist; feature-flagged so it can ship after Google | Backend |
| Claude Code agents drift from the spec or over-build | Medium | High | Requirement IDs in every task, orchestrator review against acceptance criteria, usage budgets per phase | Orchestrator |
| Local LLM quality too low for demos | Medium | Low | Gateway switches to Claude API with a small monthly budget for demos | AI |

### Wireframe review decisions (7 Dec 2026)

Low-fidelity wireframes of all 29 MVP screens were checked against this PRD. Mohsin approved the screens and the fixes below. Scope, phases and the cut order are unchanged.

| Issue | Decision | Where |
| --- | --- | --- |
| Portal language versus English-only UI | The portal stays English only. Preferred language drives article locale, AI draft language and the requester-language rule condition | WEB-04 |
| Agent reporting | Agents see their own figures and their groups' figures, as the permissions matrix says | RPT-01, section 19 |
| Drag-only reordering fails WCAG 2.2 SC 2.5.7 | Every drag also works with Move up and Move down buttons | A11Y-06, ADM-04, RUL-03, KB-01 |
| Chat transcript | Sent by email only when the customer asks | J2.6, CHT-07 |
| AI budget | 2,000,000 tokens is the default and the platform cap; admins can lower it | AI-01 |
| privacy.manage | Held by every admin in the MVP | PRV-01, PRV-02 |
| Agent ticket scope | All, My groups, or Assigned to me ("their organisation" removed) | IAM-06 |
| Bulk edit versus 50-row pages | "Select 50 more matching" reaches the 100 limit | TKT-06 |
| Access mode only covered email | Also governs portal sign-up, the web form and chat | TEN-05 |
| Inconsistent copy and end reasons | One file-type message; "visitor left" for both CHT-07 and CHT-10 | CHT-06, CHT-10 |
| Missing stories | Added TEN-06 getting-started checklist, WEB-05 portal account, WS-08 customer and organisation pages | sections 5 to 7 |
| Missing scenarios | 2FA reset and recovery-code regeneration, role-change sessions, submit as status and agent-created tickets, Needs review after erasure, suspended-mail permission, portal status mapping, declining a chat offer | IAM-02, IAM-07, TKT-01, PRV-02, EML-04, WEB-03, CHT-04 |

### Open questions

- [ ] Product name and domain (needed for email sender domain, Apple Sign in and the tunnel hostname). Recommendation: decide before week 2.
- [ ] Email provider: Postmark, Resend or Amazon SES. Recommendation: Postmark for inbound parsing quality and deliverability; confirm free-tier limits before choosing.
- [ ] Object storage on the Mac mini: MinIO container (recommended) or local disk behind the same interface.
- [ ] Malware scanner: ClamAV container (recommended) given memory use on the Mac mini; check RAM headroom in week 1.
- [ ] Local LLM model for Ollama on the M4 (size versus speed); decide after the week 8 eval run.
- [ ] Which EU cloud at gate G4 (Render or Fly.io) and whether to keep Cloudflare in front.
- [ ] Seeded intent list for AI triage: use the generic 10 or tailor to ecommerce and SaaS demo tenants.
- [ ] Whether agents may edit KB by default (current: yes, admins can revoke).
- [ ] Bot check on the web form. Recommendation: Cloudflare Turnstile, as Cloudflare is already a sub-processor; confirm its cookie use at G4.
- [ ] Owner transfer and workspace delete (in the permissions matrix, no story yet). Recommendation: V1, with a manual operations runbook until then.
- [ ] Dead-letter queue page (OPS-03). Recommendation: a platform-operator page behind Cloudflare Access, never in tenant admin; tenant admins see only their own rule errors and webhook failures (OBS-04).
- [ ] Ticket delete and spam clean-up for agents. Recommendation: a bulk "mark as spam" (solve, tag spam, block sender) in V1; ticket delete stays out of the MVP.
- [ ] Help centre cookies. Recommendation: cookie-free like the widget; count article votes per day with a salted hash of IP and user agent (PRIV-01).

## Appendix A. User story and acceptance criteria standard

Every piece of work the orchestrator hands a sub-agent is one user story in the template below, and sections 5 to 13 are written in it. Those stories are complete enough to estimate and plan now (discovery). They are refined again just in time: by the orchestrator at each phase's backlog refinement, and once more when a story is assigned, against the Definition of Ready. Stories may be split, merged or reworded then; IDs stay stable and splits get suffixes (`CHT-05a`).

### Story template (copy into every task)

```markdown
## <ID> <Short title in the user's words>
Epic: <code and name> · Phase: <P0-P6> · Priority: MVP · Size: S | M | L
Persona: <named persona from section 2>

**Story**
As <specific persona>, I want <goal, not a UI element>, so that <outcome they care about>.

**Context**
<1-3 sentences: why it matters, PRD section links, journey step such as J3.4>

**Acceptance criteria**
Scenario: <happy path, one behaviour>
  Given <starting state>
  And <more state>
  When <one action by a user or the system>
  Then <observable outcome>
  And <more outcomes>

Scenario: <alternative path>
Scenario: <validation or error>
Scenario: <permission or tenant isolation>
Scenario Outline: <same behaviour, varied data>
  Examples:
    | input | outcome |

**Rules** (measurable criteria that are not scenarios)
- [ ] <for example: p95 under 300 ms on the seeded 100k-ticket tenant>

**Non-functional links:** <NFR IDs from section 18>
**Out of scope:** <explicit exclusions>
**Depends on:** <story IDs>
**Agent notes:** <tables, endpoints, packages likely touched>
**Test mapping:** <each scenario becomes a test tagged @<ID>>
```

### Writing the story

- **Specific persona.** Use the section 2 personas (Priya, Marco, Aisha, Tom, the tenant developer), not "user".
- **Goal, not interface.** "I want to see which tickets are about to breach", not "I want a red badge".
- **Benefit is an outcome.** The "so that" says why the persona cares; if it cannot be written, question the story.
- **INVEST.** Independent, Negotiable, Valuable, Estimable, Small, Testable.
- **Small means one agent session.** Size S is under half a day of agent work, M about a day, L up to two days. Anything bigger is split using SPIDR: by Spike, Path, Interface, Data or Rules.
- **Enabler work still has a user.** Isolation, event logs and the LLM gateway are written for the persona who benefits (for example, the owner whose data must not leak).

### Writing acceptance criteria

- **Outcome, not implementation.** Describe what is observable (API response, UI state, email sent, row stored), never the code path.
- **Declarative Gherkin.** Given, When, Then in business language; one When per scenario; no clicks, selectors or coordinates.
- **Testable and measurable.** Numbers instead of adjectives: "within 2 seconds", never "fast" or "user-friendly".
- **Independent scenarios.** Each scenario sets up its own Given and passes or fails on its own.
- **Coverage.** At least the happy path, one alternative or edge case, one validation or error case, and for anything that reads or writes tenant data, one permission or tenant-isolation case. UI stories add an accessibility scenario or rule.
- **Size check.** Three to eight scenarios. More than eight means the story should be split.
- **Scenario Outline** with an Examples table when the same behaviour varies only by data.
- **Not repeated per story:** the Definition of Done below covers code quality, tests, docs and security for every story.

### Definition of Ready (orchestrator checks before assigning)

- [ ] Story follows the template, with persona, goal and benefit filled in
- [ ] Acceptance criteria cover happy, alternative, error and permission paths
- [ ] Dependencies are merged or explicitly stubbed
- [ ] Size is S, M or L; anything larger has been split
- [ ] Affected tables, endpoints and packages are named in the agent notes
- [ ] Open questions that block it are answered or the story is parked

### Definition of Done (applies to every story)

- [ ] Every scenario has an automated test tagged with the story ID, written before the implementation and now passing
- [ ] Lint, type check, unit, integration and affected end-to-end tests pass in CI
- [ ] Cross-tenant leak tests pass; RLS policy exists for any new table
- [ ] Security review agent has approved any change touching auth, sessions, RLS, uploads, webhooks, AI or personal data, and you have approved at gate G2 where required
- [ ] OpenAPI spec, migrations and docs updated; no secrets added
- [ ] Accessibility checks pass for changed screens
- [ ] Pull request names the story ID and links each scenario to its test
- [ ] Orchestrator has reviewed against the acceptance criteria and merged

### How sub-agents use it

1. The orchestrator copies the story into the task, adds branch name `story/<ID>-<slug>`, and assigns it.
2. The agent turns each scenario into a failing test first, tagged `@<ID>`.
3. It implements until the tests pass, then opens a pull request listing each scenario and its test.
4. QA and, where required, the security reviewer check each scenario against the running build before the orchestrator merges.

Sources for this standard: [Atlassian, User stories](https://www.atlassian.com/agile/project-management/user-stories); [Atlassian, Acceptance criteria](https://www.atlassian.com/work-management/project-management/acceptance-criteria); [INVEST](<https://en.wikipedia.org/wiki/INVEST_(mnemonic)>); [Mountain Goat Software, story splitting](https://www.mountaingoatsoftware.com/agile/user-stories/story-splitting-how-to-split-user-stories-so-teams-can-finish).

## Sources

- [Stage 2 Feature Map](https://claude.ai/artifact/VBmqDGqP4tzKTTAa25Pj7J) (signed off 6 December 2026) and its source list
- Zendesk Administrator Guide, June 2013 (uploaded PDF): roles, groups and organisations (ch. 1 and 2), ticket fields and on-hold status (ch. 4), trigger and automation conditions and actions (ch. 6), SLA service targets (ch. 7), suspended email (ch. 8), multiple languages (ch. 11)
- [Zendesk API reference](https://developer.zendesk.com/api-reference/introduction/introduction/) for resource naming
- [pluno.ai Zendesk best practices](https://pluno.ai/blog/zendesk-best-practices) and [automation guide](https://pluno.ai/blog/zendesk-automation-guide-2026) for automation limits addressed in RUL-03 and RUL-04
