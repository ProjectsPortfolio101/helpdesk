# Design glossary

One word per thing, used the same way in UI text, `packages/i18n` keys and test names.
Owner: product-designer. Started with ARCH-03 (10 Dec 2026); the words for the rating (CHT-12) and
the transcript copy (CHT-13) were added with ARCH-04b (10 Dec 2026). Where the PRD's Gherkin fixes a
string, the PRD wins and this file follows it.

| Word | Means | Use it for | Never say (in the interface) |
| --- | --- | --- | --- |
| Inbox | The shared list where agents land: chats and tickets together (WS-09) | Rail item, page title, `inbox.*` keys | Home, dashboard, queue (as a screen name) |
| List | One saved selection of tickets an agent picks at the top of the inbox (the PRD's "view", RUL-01) | The list picker: "List: Unassigned in my group" | Folder, filter (a filter is the row below) |
| Chat | What the agent sees and handles: one live exchange with a visitor. The PRD's strings use this word ("Lee has this chat", "This chat was taken", the "Chats" filter) | Every UI string, `chat.*` keys | Session, thread, conversation (see next row) |
| Conversation | The same thing as a stored object: API, database, routes (`/conversations/<id>`), webhooks, reports | Engineering documents and route names only | Do not show "conversation" to agents next to "chat"; pick "chat" |
| Ticket | A request with a lifecycle, SLA and rules. Lives only in the helpdesk. A chat is never a ticket | "Create ticket", "Tickets from this chat" | Case, issue |
| Create ticket | The agent's action that makes a ticket from a chat (CHT-11) | Button label, `chat.action.createTicket` | Convert, escalate, turn into |
| Visitor | The person in a chat before they are linked to a customer record | Side panel heading "Visitor", "Visitor 4821" for an unnamed one | Lead, guest, anonymous user |
| Customer | A person with a record in the workspace; a visitor becomes one when an agent links the chat | Side panel heading "Customer", "Linked to customer" | Requester (ticket field name only), contact |
| Link | Attach this chat to an existing customer after the agent confirms (CHT-02b) | "Link", "Linked to customer" | Merge, match (as a verb), identify |
| Queue | The group a waiting chat is waiting for | "Waiting · Support · 2 min", fact "Queue" | Department, team (as a queue name) |
| Waiting | A chat no agent has yet. The only chat label besides an agent's name (WS-09) | Badge "Waiting · {queue} · {wait}" | New, unassigned, pending, on hold |
| Ended | A chat that is over, whoever ended it | The "Ended" filter, "This chat ended at 10:20" | Closed, solved, resolved, archived |
| Offer | A new chat shown to one agent for 30 seconds to accept or decline (CHT-04) | "New chat", "Offer ends in 24 s" | Invite, ring, request |
| Internal note | Text only agents see, in a chat or a ticket | "Internal note", "Add note" | Private message, whisper, comment |
| Macro | A saved reply an agent inserts (RUL-02) | "Macros" | Canned response, snippet |
| Article | A knowledge base article | "Articles" | Doc, FAQ |
| Knowledge base | The place agents manage articles. "Help centre" is the customer-facing site | Rail item (pending decision D1) | Docs |
| Online, Away, Offline | The agent's own status (WS-05) | Status control, always as a word beside the dot | Available, busy, invisible |
| Lost connection | The visitor's browser is not connected right now (ADR 0011) | Fact "Visitor: Lost connection" | Offline (that is an agent status), disconnected, gone |
| Reconnecting | The agent's own app has lost its live connection (WS-01) | "Reconnecting…" | Offline, error |
| Notifications | The agent's list of things that happened to them (WS-06) | Rail item | Alerts, activity |
| Rating | The visitor's answer to "How was this chat?" when a chat ends: one of three choices and an optional comment (CHT-12). Given once; it cannot be changed | The widget question "How was this chat?"; the agent-side fact "Rating"; `chat.rating.*` keys | CSAT, satisfaction, survey, review, feedback (that is the thumbs on an article), stars, score (for one chat) |
| Great, Okay, Not good | The three choices of a rating, always in this order. Each is a face with its word visible beside or under it; the word is the accessible name (CHT-12) | The three choices in the widget, the value agents see, the labels in chat reports | Good, Bad, Poor, Happy, Sad, Neutral, a number, an emoji's own name |
| Comment | The optional text a visitor adds to a rating, up to 500 characters (proposed in the PRD). Personal data: never logged | The box under the three choices; the agent-side fact "Comment" | Feedback, review, reason, note (a note is internal) |
| Chat rating | The workspace setting that switches ratings on or off; on by default (CHT-12) | Settings label | CSAT survey, satisfaction survey |
| Rating score | Share of Great minus share of Not good, for the workspace and per agent (CHT-12) | Chat reports | CSAT, NPS, satisfaction rate, a bare percentage with no name |
| Copy | What the visitor asks for and receives: an email holding the chat's messages (CHT-13) | Visitor-facing strings only: "Email me a copy", "We couldn't send a copy this time"; `chat.copy.*` keys | Transcript (to a visitor), export, log, history, record |
| Transcript | The full record of one chat: every message with sender and time, without internal notes. It is what agents read and what a copy holds | Agent and admin strings: "Ticket 42 keeps a copy of this transcript" | Log, recording, export, history (history is a visitor's earlier chats) |
| Chat transcripts | The workspace setting that lets visitors ask for a copy; off by default (CHT-13) | Settings label | Email copies, transcript emails (as the setting's name) |
| Transcript note | The read-only internal note on a ticket that holds the transcript of the chat it came from (CHT-11) | The label on that note | Chat log, conversation copy |

Conflict recorded: the product-designer's standing brief says "a conversation is the thing in it"
for UI text. The approved PRD strings say "chat" for the thing agents see. The PRD ranks higher, so
the interface says "chat" and "conversation" stays an engineering word (ARCH-03, 10 Dec 2026).

Two words for one email, on purpose: the visitor is offered a "copy" (the PRD's strings for Tom say
"Email me a copy"), while agents and admins read and switch on "transcripts" (the PRD's words for
Aisha and Marco). Never show "transcript" to a visitor or "copy" as the name of the setting
(ARCH-04b, 10 Dec 2026). The subject line of that email is not fixed by the PRD; it is settled in
the CHT-13 screen spec.

Not decided here: the name of the rail item where agents manage articles ("Knowledge base" or
"Help centre") is decision D1 for Mohsin; the row above assumes "Knowledge base" until he answers.
