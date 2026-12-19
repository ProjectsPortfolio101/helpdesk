# Helpdesk + Live Chat: requirements baseline

19 Dec 2026 · Mohsin · extracted from the first attempt (`ProjectsPortfolio101/helpdesk`, 8 to 18 Dec 2026)

This is **what** we are building, carried over from the first attempt. It deliberately carries over
none of **how** that attempt planned or ran the work (phases, gates, agent lanes, budgets, hooks).
It seeds the new repo's spec: `/grill-with-docs` and `/to-spec` start from this file, and
`/to-tickets` turns it into vertical slices.

Detail lives in `reference/` (copied as it stood on 19 Dec 2026):

| File | What it holds | Use it for |
| --- | --- | --- |
| `reference/prd/PRD-full-2026-12-17.md` | The full 6,989-line PRD with Gherkin acceptance criteria for every story | Copying the scenarios for one ticket into that ticket, never reading end to end |
| `reference/prd/feature-map.md` | 164 features tagged MVP, V1, Later, Won't, with competitor comparison | Settling "is this in scope?" |
| `reference/decisions/chat-redesign-decisions.md` | 27 decisions on how live chat works (chats are not tickets, routing, ending, ratings, retention) | Chat slices; these were Mohsin's calls and still stand |
| `reference/design/DESIGN.md`, `theme.css` | The approved design system (direction A "calm and refined": cool grey, white cards, one emerald accent, Inter font) and its colour tokens | Every screen |
| `reference/design/glossary.md` | The words the product uses on screen | Seeding `CONTEXT.md` |
| `reference/design/specs/WS/WS-09-shared-inbox/` | Screen spec and 22 mock-ups (1280 and 375 px) for the shared inbox and agent chat screens | The inbox and chat slices |

The 94 user stories below are numbered for convenience; the bracketed code (for example `TKT-03`)
finds the full acceptance criteria in the old PRD.

## Problem Statement

Support teams of 2 to 25 people at small and mid-sized businesses work across a shared email
inbox, a separate chat tool and a wiki. Context is split between tools, nobody clearly owns a
conversation, and response times are guessed rather than measured.

Zendesk solves this but is priced and shaped for larger teams, and its rule engine has well-known
sharp edges: hourly automations that miss runs or loop, triggers that silently overwrite each other,
data lost when a field is deleted, and SLA reports nobody can audit. Live chat is usually a paid
extra. Every competitor now leads with AI, but small teams distrust bots that answer customers
unsupervised; they want help for their own agents first. They also need to know their customers'
data is safe under UK and EU GDPR.

## Solution

One product, one shared inbox: email, web form and portal requests arrive as tickets with a full,
auditable history; live chats arrive as chats in the same inbox, in real time, and an agent can make
a ticket from a chat when follow-up is needed. Admins get Zendesk's familiar model (groups,
organisations, custom fields, lists, macros, triggers, automations, one SLA policy, business hours)
with the sharp edges removed: rules can be previewed before saving, cannot loop, and every change
they make is attributed. A versioned knowledge base powers a public help centre and suggests
articles before a customer submits. AI drafts and summarises for agents but never sends on its own.
Each company's data is sealed off from every other company's, and export, erasure and retention work
end to end. A new company goes from sign-up to receiving its first ticket in under 15 minutes.

## User Stories

Words: a **chat** (stored as a conversation) is never a **ticket**; a **visitor** becomes a **customer** only when an agent links them; a **list** is what Zendesk calls a "view".

Actors: **owner** (Priya, runs the company account), **admin** (Marco, builds the rules), **agent**
(Aisha, works email and chat), **customer** (Tom, asks for help), **visitor** (someone in a chat not yet
linked to a customer), **developer** (integrates other systems), **operator** (Mohsin, runs the service).
The code in brackets is the old PRD's requirement ID, kept so the detailed criteria can be found.

### Workspace and access

1. As an owner, I want to create a workspace with my own address, timezone and language, so that my team has its own helpdesk in minutes (TEN-01).
2. As an owner, I want my company's data sealed off from every other company's, so that no other customer of the product can ever see it (TEN-02).
3. As an owner, I want my workspace to start with working groups, lists, triggers, automations, an SLA policy and business hours, so that I can take tickets on day one (TEN-03).
4. As an owner, I want to try the product with realistic demo data that I can remove in one step, so that I can explore before going live (TEN-04).
5. As an owner, I want to choose whether anyone, only registered customers, or only people from allowed domains can raise tickets, so that I control who reaches my team (TEN-05).
6. As an owner, I want a getting-started checklist, so that I know what is left before the helpdesk is ready (TEN-06).
7. As any user, I want to sign in with email and password, verify my email, reset a forgotten password and be locked out after repeated wrong passwords, so that my account is secure (IAM-01).
8. As an owner, I want every agent, admin and owner to use two-factor authentication with recovery codes, so that a stolen password is not enough to read customer data (IAM-02).
9. As any user, I want to see my active sessions and end any of them, so that I can sign out a lost device (IAM-04).
10. As an owner, I want each role (owner, admin, agent, customer) to have exactly the access it needs, so that nobody can change what they should not (IAM-05).
11. As an admin, I want to limit an agent to all tickets, their groups' tickets or only their own, so that sensitive queues stay private (IAM-06).
12. As an admin, I want to invite, resend, revoke and remove agents, so that the team list is always current (IAM-07).
13. As an agent, I want a shopper who is already signed in on our website to be recognised in chat, so that I do not have to ask who they are (IAM-08).

### Tickets and the agent workspace

14. As an agent, I want every request tracked as a ticket with a clear lifecycle (new, open, pending, on hold, solved, closed), so that nothing falls through (TKT-01).
15. As an agent or admin, I want the full history of every change, showing who or which rule made it, so that I can always answer "why did this happen?" (TKT-02).
16. As an agent, I want to reply publicly or leave internal notes, so that I can talk to the customer and to colleagues on the same ticket (TKT-03).
17. As an agent or customer, I want to attach files that are scanned and only reachable by people allowed to see the ticket, so that sharing files is safe (TKT-04).
18. As an agent, I want to copy in other people on a ticket, so that everyone involved stays informed (TKT-05).
19. As an agent, I want to update many tickets at once, so that I can clear a backlog quickly (TKT-06).
20. As an agent, I want to mark a ticket as a duplicate of another, so that the customer gets one answer (TKT-07).
21. As an agent, I want to search tickets, customers and articles quickly, so that I can find anything in seconds (TKT-08).
22. As an admin, I want to delete a ticket and restore it within a grace period, so that mistakes are recoverable (TKT-09).
23. As an agent, I want my lists to update live as tickets change, so that I always work from the current queue (WS-01).
24. As an agent, I want the ticket, the customer, their organisation and their earlier requests on one screen, so that I have the whole story (WS-02).
25. As an agent, I want it to be obvious whether I am writing a public reply or an internal note, so that I never send a private note by mistake (WS-03).
26. As an agent, I want to see when a colleague is viewing or replying to the same ticket, so that we do not both answer (WS-04).
27. As an agent, I want to set myself Online, Away or Offline and a chat capacity, so that I only get the chats I can handle (WS-05).
28. As an agent, I want to be notified about what matters to me (assignments, mentions, chats offered), so that I react quickly (WS-06).
29. As an agent, I want my emails signed consistently, so that replies look professional (WS-07).
30. As an agent, I want to see and edit a customer or organisation, so that records stay accurate (WS-08).
31. As an agent, I want chats and tickets in one inbox, so that I do not switch between tools (WS-09).

### Email, web form and portal

32. As an owner, I want to receive support email from our existing address by forwarding it, so that customers keep writing to the address they know (EML-01).
33. As an agent, I want replies to stay in the right ticket thread, so that conversations are not split (EML-02).
34. As an owner, I want our replies to look like they come from our own domain, with SPF and DKIM checked, so that customers trust them and they are not marked as spam (EML-03).
35. As an agent, I want spam, auto-replies and mail loops kept out of the queue, so that I only see real requests (EML-04).
36. As an admin, I want to allow and block senders, so that I control what becomes a ticket (EML-05).
37. As a customer, I want to ask for help through a form on the company's website, so that I do not need to write an email (WEB-01).
38. As a customer, I want relevant articles suggested while I type my request, so that I may get an answer before I submit (WEB-02).
39. As a customer, I want to follow all my requests in one place, so that I can see their status (WEB-03).
40. As a customer, I want to manage my profile and security, so that my account is mine to control (WEB-04).
41. As a customer, I want to create a portal account, so that I can track requests over time (WEB-05).

### Live chat

42. As an owner, I want to install the chat widget by pasting one snippet, so that chat goes live on my site in minutes (CHT-01).
43. As a visitor, I want to start a chat and type straight away (or fill a short pre-chat form if the company switched it on), so that getting help is effortless (CHT-02).
44. As a visitor, I want my chat to continue when I move to another page or reload, so that I never start again (CHT-03).
45. As an admin, I want new chats offered to an available agent in the right queue, respecting status and capacity, so that chats are answered fairly and fast (CHT-04).
46. As an agent or visitor, I want messages delivered in real time, in order, never lost and never duplicated, so that the chat feels like talking (CHT-05).
47. As an agent or visitor, I want to send files in chat, so that we can share screenshots and documents (CHT-06).
48. As an agent, I want to transfer a chat to a colleague or group, or end it, so that the right person handles it (CHT-07).
49. As a visitor, I want to leave a message when the team is offline, so that I still get help (CHT-08).
50. As an agent, I want to work several chats side by side in the workspace, so that I can handle my capacity (CHT-09).
51. As an agent or visitor, I want the chat to recover by itself after a lost connection, so that a network blip does not end the conversation (CHT-10).
52. As an agent, I want to create a ticket from a chat, keeping its transcript as a read-only note, so that follow-up work is tracked (CHT-11).
53. As a visitor, I want to rate a chat Great, Okay or Not good with an optional comment, so that the company hears how it went (CHT-12).
54. As a visitor, I want to get a copy of my chat by email when the company has switched that on, so that I keep a record (CHT-13).
55. As a visitor, I want to chat without a cookie banner, so that help is not hidden behind consent prompts (PRV-05).

### Admin model and rules

56. As an admin, I want to organise agents into groups, so that work goes to the right team (ADM-01).
57. As an admin, I want customers grouped into organisations, recognised by email domain, so that I see which company a request comes from (ADM-02).
58. As an admin, I want custom ticket fields, and deleting one never loses data already captured, so that I record what my business needs safely (ADM-03).
59. As an admin, I want to arrange the ticket form, so that agents and customers see fields in a sensible order (ADM-04).
60. As an admin, I want business hours and holidays, so that SLAs and automations count working time correctly (ADM-05).
61. As an admin, I want to clone a rule or list, so that I can build variations quickly (ADM-06).
62. As an agent, I want saved lists of tickets that I can pick, sort and share with a group, so that I work the right queue (RUL-01).
63. As an agent, I want macros that I preview before applying, so that common answers are fast and safe (RUL-02).
64. As an admin, I want triggers that act when tickets change, run in a clear order and cannot loop, so that routine work happens by itself (RUL-03).
65. As an admin, I want automations that act on time passing and never miss a run or fire twice, so that follow-ups and closures are reliable (RUL-04).
66. As an admin, I want to see which tickets a rule would match before I save it, so that I do not break the queue (RUL-05).
67. As an admin, I want placeholders such as the customer's name in messages, so that automatic replies feel personal (RUL-06).
68. As an admin, I want to know who changed a rule and when, so that I can trace surprises (RUL-07).

### SLAs

69. As an owner, I want to promise response and resolution times by priority, counted in business hours, so that customers know what to expect (SLA-01).
70. As an admin, I want to audit why each SLA target was met or missed, so that reports can be trusted (SLA-02).
71. As an agent, I want tickets about to breach highlighted, so that I act in time (SLA-03).

### Knowledge base and help centre

72. As an admin, I want to organise help content in categories and sections, so that customers can browse it (KB-01).
73. As an agent, I want to write, preview and publish an article, so that common questions have public answers (KB-02).
74. As an agent, I want to see and restore earlier versions of an article, so that mistakes can be undone (KB-03).
75. As an owner, I want articles in several languages, so that customers read help in their own language (KB-04).
76. As a customer, I want to search the help centre, so that I find answers myself (KB-05).
77. As a customer, I want a branded public help centre, so that help feels like part of the company's site (KB-06).
78. As a customer, I want to say whether an article helped, so that the company improves it (KB-07).
79. As an agent, I want to find and insert articles while replying, so that answers are consistent (KB-08).

### AI assist

80. As an owner, I want AI to be redacted of personal data, logged, kept within a monthly budget and switchable off, so that it is safe and its cost is predictable (AI-01).
81. As an agent, I want a first draft of my reply grounded in our articles, which I edit and send myself, so that I answer faster without the AI speaking for me (AI-02).
82. As an agent, I want a summary of a long ticket, so that I catch up in seconds (AI-03).
83. As an agent, I want triage suggestions (priority, group, tags) on new tickets that I accept or reject, so that routing is faster (AI-04).
84. As the operator, I want AI quality proven against an evaluation set before release, so that a model or prompt change never makes drafts worse unnoticed (AI-05).
85. As a customer or agent, I want to see where AI was used, so that the product is honest about it (AI-06).

### Integrations, privacy and reporting

86. As a developer, I want signed webhooks for ticket events, retried on failure, so that our other systems stay in step (INT-01).
87. As the operator, I want to swap email providers without rewriting the app, so that we are not locked in (INT-02).
88. As an admin, I want Slack alerts for important tickets, so that the team sees urgent work where they already are (INT-03).
89. As an owner, I want to give a customer a copy of their data, so that I meet access requests (PRV-01).
90. As an owner, I want to erase a customer on request, keeping tickets for reporting with the requester shown as "Erased user", so that I meet erasure requests (PRV-02).
91. As an owner, I want old tickets and chats deleted automatically after a retention period, or by hand, so that we keep data no longer than needed (PRV-03, PRV-06).
92. As an owner, I want a tamper-proof audit log of sensitive actions, so that I can prove who did what (PRV-04).
93. As an owner or admin, I want reports on volume, response and resolution times, SLA attainment, chat waits and ratings, and AI draft acceptance, so that I can see whether support is improving (RPT-01).
94. As an admin, I want to export tickets to a spreadsheet, so that I can analyse them elsewhere (RPT-02).


## Domain rules that must survive into the new build

These are product decisions, not technology choices. The technology is chosen again in the new repo.

- **Every company is a tenant, and tenants never see each other's data.** Every tenant-owned record
  carries the tenant's ID, isolation is enforced by the database itself, and every slice that touches
  tenant data has a test that tries to read another tenant's data and fails.
- **Every ticket change is an event.** Changes are appended to the ticket's history with who or what
  made them (agent, customer, a named trigger, automation or macro, AI, API, system). Emails, webhooks
  and notifications are sent from those events, never inline in the request.
- **A chat is not a ticket.** Chats (stored as conversations) are their own records in the same shared
  inbox. An agent can make one or more tickets from a chat by hand; the ticket gets the transcript as a
  read-only internal note and a link back. SLAs and rules apply to tickets only.
- **Chat ends when the visitor goes quiet** (default 5 minutes after the agent's last message), when
  either side ends it, or when the visitor leaves; a new message starts a new chat. No formal chat
  statuses: an open chat shows "Waiting" or the agent who has it; ended chats sit behind an "Ended" filter.
- **Routing:** least busy, then longest idle; capacity default 3 (admin sets 1 to 10); agent status
  Online, Away, Offline. Offline visitors leave a message, which becomes a ticket.
- **A visitor becomes a customer only when an agent links them.** A matching email is suggested, the
  agent confirms. Visitors never see another customer's record.
- **AI helps agents, never speaks for them.** Drafts, summaries and triage suggestions only; personal
  data is redacted before any model call; every call is logged; per-tenant monthly budget and an off switch.
- **Privacy from day one (UK and EU GDPR).** Export and erasure of a customer cover tickets, chats,
  transcript copies and files; erased requesters show as "Erased user"; retention defaults are 12 months
  for chats (unlinked anonymous chats 90 days); an append-only audit log of sensitive actions.
- **Demo data only** until a deliberate move to production hosting with a DPA and privacy notice.
- **English only, every string externalised; WCAG 2.2 AA.**

## Success measures at MVP sign-off

| Measure | Target |
| --- | --- |
| Sign-up to first ticket received | Under 15 minutes in a scripted run |
| Chat message latency, agent to customer | p95 under 500 ms |
| Cross-tenant leak tests | 100% passing in CI on every merge |
| Accessibility | Zero WCAG 2.2 AA violations in automated scans of core screens |
| AI draft usefulness | At least 60% of drafts sent with light or no edits, 50-ticket demo script |

## Out of scope for the MVP

Billing, plans and seat limits; a customer-facing AI agent (first V1 epic); social channels, SMS and
voice; dark mode (tokens exist, theme ships in V1); native mobile apps; Google and Apple sign-in (V1);
a Zendesk importer (V1); any real customer data before the production move.

## If the build runs late, cut in this order

1. Knowledge base languages (keep the language field). 2. Knowledge base versioning. 3. Slack alerts.
4. AI sentiment and priority suggestions. 5. Collision detection ("Aisha is viewing").
Nothing in tenancy, sign-in and access, privacy or the ticket history may be cut.

## Suggested first slices (to be confirmed with `/to-tickets`)

1. **Walking skeleton:** an owner signs up, gets a workspace and sees an empty inbox, deployed to a
   preview URL (stories 1, 2, 7).
2. **First ticket:** a customer submits the web form; an agent sees the ticket and replies (14, 16, 37).
3. **First chat:** a visitor starts a chat on a test page and an agent answers it in real time (42, 43, 45, 46).
4. Then widen: email in and out, lists, rules, SLAs, knowledge base, AI, privacy, reports.
